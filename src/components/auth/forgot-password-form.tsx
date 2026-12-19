"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { AuthNotice } from "@/components/auth/auth-notice";
import { FormErrorSummary } from "@/components/auth/error-summary";
import { FormField, fieldAria, focusFirstInvalid } from "@/components/auth/form-field";
import { SubmitButton } from "@/components/auth/submit-button";
import { Input } from "@/components/ui/input";
import { friendlyAuthError } from "@/lib/auth/errors";
import { fieldErrors, forgotPasswordSchema } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/client";

export function ForgotPasswordForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      focusFirstInvalid(formRef.current);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
      });
      // Only surface throttling. Every other outcome (including "no such
      // account") looks identical, so the form cannot be used to probe emails.
      if (error && (error.status === 429 || /rate|too many/i.test(`${error.code ?? ""} ${error.message}`))) {
        setFormError(friendlyAuthError(error, "forgot").text);
        return;
      }
      setSentTo(parsed.data.email);
    } catch {
      setFormError(friendlyAuthError({ message: "network" }, "forgot").text);
    } finally {
      setLoading(false);
    }
  }

  if (sentTo) {
    return (
      <div className="space-y-4 rounded-xl border border-border bg-card p-6 text-center" role="status">
        <span className="mx-auto grid size-10 place-items-center rounded-full bg-muted text-foreground">
          <MailCheck className="size-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Check your inbox</h2>
          <p className="text-base text-muted-foreground">
            If an account exists for <span className="font-medium text-foreground">{sentTo}</span>, we sent a link to
            reset your password. It can take a minute to arrive.
          </p>
        </div>
        <Link href="/login" className="inline-flex min-h-11 items-center text-base font-medium text-foreground underline underline-offset-4 sm:text-sm">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form method="post" ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={loading}>
      <FormErrorSummary errors={errors} fields={[{ id: "email", label: "Email" }]} />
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
      <SubmitButton loading={loading} loadingText="Sending link…">
        Send reset link
      </SubmitButton>
    </form>
  );
}
