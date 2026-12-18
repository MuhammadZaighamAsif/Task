import type { NextRequest } from "next/server";
import { buildCsp, cspHeaderName, generateNonce, isCspEnforced } from "@/lib/security/csp";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Per request: create a CSP nonce, hand it to the app (x-nonce, and the policy
 * itself so Next.js can stamp its own scripts), refresh the Supabase session,
 * and send the policy on the response. Report-only unless CSP_ENFORCE=true.
 */
export async function proxy(request: NextRequest) {
  const enforce = isCspEnforced(process.env.CSP_ENFORCE);
  const nonce = generateNonce();
  const policy = buildCsp({
    nonce,
    isDev: process.env.NODE_ENV === "development",
    plausibleDomain: process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    upgradeInsecureRequests: enforce && process.env.NODE_ENV === "production",
  });
  const headerName = cspHeaderName(enforce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(headerName, policy);

  const response = await updateSession(request, requestHeaders);
  response.headers.set(headerName, policy);
  return response;
}

export const config = {
  matcher: [
    // Skip static files, images and the Stripe webhook (it must receive the raw request).
    // api/public is the anonymous health check: it needs no session and must set no cookies.
    "/((?!_next/static|_next/image|favicon.ico|api/stripe/webhook|api/public|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
