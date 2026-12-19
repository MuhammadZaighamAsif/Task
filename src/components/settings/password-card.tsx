"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { AuthNotice } from "@/components/auth/auth-notice";
import { FormField, fieldAria, focusFirstInvalid } from "@/components/auth/form-field";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrengthHint } from "@/components/auth/password-strength";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { friendlyAuthError } from "@/lib/auth/errors";
import { changePasswordSchema, fieldErrors } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/client";

export function PasswordCard() {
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
        setFormError(friendlyAuthError(error, "settings").text);
        return;
      }
      setPassword("");
      setConfirmPassword("");
      toast.success("Password updated");
    } catch {
      setFormError(friendlyAuthError({ message: "network" }, "settings").text);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <form method="post" ref={formRef} onSubmit={onSubmit} noValidate aria-busy={loading}>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Choose a new password for your account.</CardDescription>
        </CardHeader>
        <CardContent className="mt-4 space-y-4">
          {formError ? <AuthNotice tone="error">{formError}</AuthNotice> : null}
          <div className="max-w-md space-y-4">
            <FormField
              id="new-password"
              label="New password"
              error={errors.password}
              hint={<PasswordStrengthHint password={password} />}
            >
              <PasswordInput
                id="new-password"
                name="new-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-9"
                {...fieldAria("new-password", errors.password, true)}
              />
            </FormField>
            <FormField id="confirm-password" label="Confirm new password" error={errors.confirmPassword}>
              <PasswordInput
                id="confirm-password"
                name="confirm-password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-9"
                {...fieldAria("confirm-password", errors.confirmPassword)}
              />
            </FormField>
          </div>
        </CardContent>
        <CardFooter className="mt-4 justify-end">
          <Button type="submit" disabled={loading || password === ""}>
            {loading ? "Updating…" : "Update password"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
