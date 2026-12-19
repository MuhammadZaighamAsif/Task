"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AuthNotice } from "@/components/auth/auth-notice";
import { FormErrorSummary } from "@/components/auth/error-summary";
import { FormField, fieldAria, focusFirstInvalid } from "@/components/auth/form-field";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrengthHint } from "@/components/auth/password-strength";
import { SubmitButton } from "@/components/auth/submit-button";
import { friendlyAuthError } from "@/lib/auth/errors";
import { changePasswordSchema, fieldErrors } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setFormError(null);

    const parsed = changePasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      focusFirstInvalid(formRef.current);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const { error } = await createClient().auth.updateUser({ password: parsed.data.password });
      if (error) {
        setFormError(friendlyAuthError(error, "reset").text);
        return;
      }
      toast.success("Password updated");
      router.push("/dashboard");
      router.refresh();
    } catch {
      setFormError(friendlyAuthError({ message: "network" }, "reset").text);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form method="post" ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={loading}>
      <FormErrorSummary errors={errors} fields={[
          { id: "password", label: "New password" },
          { id: "confirmPassword", label: "Confirm new password" },
        ]} />
      {formError ? <AuthNotice tone="error">{formError}</AuthNotice> : null}
      <FormField id="password" label="New password" error={errors.password} hint={<PasswordStrengthHint password={password} />}>
        <PasswordInput
          id="password"
          name="new-password"
          autoComplete="new-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          {...fieldAria("password", errors.password, true)}
        />
      </FormField>
      <FormField id="confirmPassword" label="Confirm new password" error={errors.confirmPassword}>
        <PasswordInput
          id="confirmPassword"
          name="confirm-password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          {...fieldAria("confirmPassword", errors.confirmPassword)}
        />
      </FormField>
      <SubmitButton loading={loading} loadingText="Updating…">
        Update password
      </SubmitButton>
    </form>
  );
}
