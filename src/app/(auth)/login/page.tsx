import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { loginErrorMessage } from "@/lib/auth/errors";
import { redirectIfSignedIn } from "@/lib/auth/guard";
import { authDestination, parseAuthParams } from "@/lib/auth/params";
import { authHref } from "@/lib/auth/redirect";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const raw = await searchParams;
  const params = parseAuthParams(raw);
  const destination = authDestination(params);
  await redirectIfSignedIn(destination);

  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to your account to continue."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link href={authHref("/signup", params)} className="font-medium text-foreground underline underline-offset-4">
            Sign up
          </Link>
        </>
      }
    >
      <LoginForm destination={destination} initialError={loginErrorMessage(raw.error)} />
    </AuthCard>
  );
}
