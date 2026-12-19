"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { AuthNotice } from "@/components/auth/auth-notice";
import { FormErrorSummary } from "@/components/auth/error-summary";
import { FormField, fieldAria, focusFirstInvalid } from "@/components/auth/form-field";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrengthHint } from "@/components/auth/password-strength";
import { SubmitButton } from "@/components/auth/submit-button";
import { Input } from "@/components/ui/input";
import { friendlyAuthError, type FriendlyError } from "@/lib/auth/errors";
import { fieldErrors, signupSchema } from "@/lib/auth/schemas";
import { authHref } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/client";

export type SignupFormProps = {
  /** Where to go after sign-up (already validated on the server). */
  destination: string;
  /** Params to carry over to the sign-in link. */
  carry: { next: string | null; upgrade: boolean; plan: string | null; interval: string | null };
};

export function SignupForm({ destination, carry }: SignupFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<FriendlyError | null>(null);
  const [loading, setLoading] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setFormError(null);

    const parsed = signupSchema.safeParse({ fullName, email, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      focusFirstInvalid(formRef.current);
      return;
    }
    setErrors({});
    setLoading(true);

    const supabase = createClient();
    const { fullName: name, email: cleanEmail, password: cleanPassword } = parsed.data;
    const metadata = name ? { full_name: name } : {};
    const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`;

    try {
      let userId: string | null = null;

      const { data: current } = await supabase.auth.getUser();
      if (current.user?.is_anonymous) {
        // Convert the guest in place so their data stays with them.
        const { data, error } = await supabase.auth.updateUser(
          { email: cleanEmail, password: cleanPassword, data: metadata },
          { emailRedirectTo },
        );
        if (error) {
          setFormError(friendlyAuthError(error, "signup"));
          return;
        }
        // A pending email change means confirmation is required first.
        if (data.user.new_email || !data.user.email) {
          setPendingEmail(cleanEmail);
          return;
        }
        userId = data.user.id;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: cleanPassword,
          options: { data: metadata, emailRedirectTo },
        });
        if (error) {
          setFormError(friendlyAuthError(error, "signup"));
          return;
        }
        // No session means the project requires email confirmation first.
        if (!data.session || !data.user) {
          setPendingEmail(cleanEmail);
          return;
        }
        userId = data.user.id;
      }

      if (name && userId) {
        // Best effort: the name is optional and can be edited in Settings.
        await supabase.from("profiles").update({ display_name: name }).eq("id", userId);
      }
      router.push(destination);
      router.refresh();
    } catch {
      setFormError(friendlyAuthError({ message: "network" }, "signup"));
    } finally {
      setLoading(false);
    }
  }

  if (pendingEmail) {
    return (
      <div className="space-y-4 rounded-xl border border-border bg-card p-6 text-center" role="status">
        <span className="mx-auto grid size-10 place-items-center rounded-full bg-muted text-foreground">
          <MailCheck className="size-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Check your inbox</h2>
          <p className="text-base text-muted-foreground">
            We sent a confirmation link to <span className="font-medium text-foreground">{pendingEmail}</span>. Open it
            to finish creating your account.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPendingEmail(null)}
          className="inline-flex min-h-11 items-center text-base font-medium text-foreground underline underline-offset-4 sm:text-sm"
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form method="post" ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={loading}>
      <FormErrorSummary errors={errors} fields={[
          { id: "fullName", label: "Full name" },
          { id: "email", label: "Email" },
          { id: "password", label: "Password" },
        ]} />
      {formError ? (
        <AuthNotice tone="error">
          {formError.text}{" "}
          {formError.suggestLogin ? (
            <Link href={authHref("/login", carry)} className="font-medium underline underline-offset-4">
              Sign in instead
            </Link>
          ) : null}
        </AuthNotice>
      ) : null}

      <FormField id="fullName" label="Full name (optional)" error={errors.fullName}>
        <Input
          id="fullName"
          name="name"
          autoComplete="name"
          autoFocus
          placeholder="Ada Lovelace"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="h-11"
          {...fieldAria("fullName", errors.fullName)}
        />
      </FormField>

      <FormField id="email" label="Work email" error={errors.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-11"
          {...fieldAria("email", errors.email)}
        />
      </FormField>

      <FormField
        id="password"
        label="Password"
        error={errors.password}
        hint={<PasswordStrengthHint password={password} />}
      >
        <PasswordInput
          id="password"
          name="new-password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          {...fieldAria("password", errors.password, true)}
        />
      </FormField>

      <SubmitButton loading={loading} loadingText="Creating account…">
        Create account
      </SubmitButton>

      <p className="text-center text-sm text-muted-foreground">
        By creating an account you agree to our{" "}
        <Link href="/terms" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground sm:min-h-0">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground sm:min-h-0">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
