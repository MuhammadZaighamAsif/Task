"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthNotice } from "@/components/auth/auth-notice";
import { FormErrorSummary } from "@/components/auth/error-summary";
import { FormField, fieldAria, focusFirstInvalid } from "@/components/auth/form-field";
import { PasswordInput } from "@/components/auth/password-input";
import { SubmitButton } from "@/components/auth/submit-button";
import { Input } from "@/components/ui/input";
import { friendlyAuthError } from "@/lib/auth/errors";
import { fieldErrors, loginSchema } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ destination, initialError }: { destination: string; initialError: string | null }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);

  // Warm up the page that follows sign-in while the person types.
  useEffect(() => {
    router.prefetch(destination);
  }, [router, destination]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setFormError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      focusFirstInvalid(formRef.current);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const { error } = await createClient().auth.signInWithPassword(parsed.data);
      if (!error) {
        // Signed in: the next page is rendered fresh with the new session, so no extra refresh is needed.
        // The button stays busy until the page changes.
        router.push(destination);
        return;
      }
      setFormError(friendlyAuthError(error, "login").text);
    } catch {
      setFormError(friendlyAuthError({ message: "network" }, "login").text);
    }
    setLoading(false);
  }

  return (
    <form method="post" ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={loading}>
      <FormErrorSummary errors={errors} fields={[
          { id: "email", label: "Email" },
          { id: "password", label: "Password" },
        ]} />
      {formError ? <AuthNotice tone="error">{formError}</AuthNotice> : null}

      <FormField id="email" label="Email" error={errors.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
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
        labelAside={
          <Link
            href="/forgot-password"
            className="-my-2.5 inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Forgot password?
          </Link>
        }
      >
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          {...fieldAria("password", errors.password)}
        />
      </FormField>

      <SubmitButton loading={loading} loadingText="Signing in…">
        Sign in
      </SubmitButton>

      <p className="text-center text-base text-muted-foreground sm:text-sm">
        Need help signing in?{" "}
        <Link
          href="/help#account"
          className="inline-flex min-h-11 items-center rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Visit the help center
        </Link>
      </p>
    </form>
  );
}
