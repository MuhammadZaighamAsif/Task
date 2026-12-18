import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

/**
 * Completes email links (sign-up confirmation, password recovery) by
 * exchanging the PKCE `code` for a session, then redirects to a safe `next`.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"), "/dashboard") ?? "/dashboard";
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, origin));

  // The provider reports problems (expired or reused link) as query params.
  if (searchParams.get("error") || searchParams.get("error_code")) {
    return fail(searchParams.get("error_code") === "otp_expired" ? "expired" : "callback");
  }
  if (!code) return fail("callback");

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail("callback");
  } catch {
    return fail("callback");
  }
  return NextResponse.redirect(new URL(next, origin));
}
