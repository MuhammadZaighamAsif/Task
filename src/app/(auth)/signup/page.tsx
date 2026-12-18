import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";
import { redirectIfSignedIn } from "@/lib/auth/guard";
import { authDestination, parseAuthParams } from "@/lib/auth/params";
import { authHref } from "@/lib/auth/redirect";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const params = parseAuthParams(await searchParams);
  const destination = authDestination(params);
  await redirectIfSignedIn(destination);

  const wantsPro = params.plan === "pro" || params.upgrade;

  return (
    <AuthCard
      title="Create your account"
      description={wantsPro ? "Create an account to continue to Pro." : "Start free. No credit card required."}
      footer={
        <>
          Already have an account?{" "}
          <Link href={authHref("/login", params)} className="font-medium text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm destination={destination} carry={params} />
    </AuthCard>
  );
}
