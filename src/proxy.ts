import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { buildCsp, cspHeaderName, isCspEnforced } from "@/lib/security/csp";
import { isPublicPage } from "@/lib/security/public-pages";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Per request: refresh the Supabase session and send the Content-Security-Policy header
 * (report-only unless CSP_ENFORCE=true). The public marketing pages skip the session step:
 * they are served from the CDN cache, never read the session on the server, and a request
 * for them should not wait on anything.
 */
export async function proxy(request: NextRequest) {
  const enforce = isCspEnforced(process.env.CSP_ENFORCE);
  const policy = buildCsp({
    isDev: process.env.NODE_ENV === "development",
    plausibleDomain: process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    upgradeInsecureRequests: enforce && process.env.NODE_ENV === "production",
  });
  const headerName = cspHeaderName(enforce);

  let response: NextResponse;
  if (isPublicPage(request.nextUrl.pathname)) {
    response = NextResponse.next();
  } else {
    const session = await updateSession(request);
    response = session.response;
    // Keep the exact page (and sheet) a signed-out visitor asked for, so sign-in lands them there.
    const { pathname, search } = request.nextUrl;
    if (session.signedIn === false && (pathname === "/dashboard" || pathname.startsWith("/dashboard/"))) {
      const login = new URL("/login", request.url);
      login.searchParams.set("next", `${pathname}${search}`);
      response = NextResponse.redirect(login);
    }
  }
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
