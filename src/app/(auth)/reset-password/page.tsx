import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthNotice } from "@/components/auth/auth-notice";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { buttonVariants } from "@/components/ui/button";
import { getViewerSafe } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  // The recovery link signs the user in via /auth/callback; without that
  // session there is nothing to authorise a password change.
  const viewer = await getViewerSafe();

  if (!viewer || viewer.isGuest) {
    return (
      <AuthCard title="This link has expired" description="Password reset links work once and expire after a short time.">
        <div className="space-y-5">
          <AuthNotice tone="info">Request a new link and open it in the same browser you used to ask for it.</AuthNotice>
          <Link href="/forgot-password" className={buttonVariants({ size: "lg", className: "h-11 w-full text-base" })}>
            Request a new link
          </Link>
          <p className="text-center text-sm text-muted-foreground">
            <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
              Back to sign in
            </Link>
          </p>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password" description="Pick something at least 8 characters long.">
      <ResetPasswordForm />
    </AuthCard>
  );
}
