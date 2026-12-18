import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";

/**
 * Refresh the Supabase session cookie on every matched request, so Server
 * Components always see a valid session. Authorization is still checked in
 * each page and route handler; this only keeps the session fresh.
 *
 * `requestHeaders` are the headers forwarded to the app (the proxy adds the
 * CSP nonce to them); the cookie header is re-synced after a session refresh.
 */
export async function updateSession(request: NextRequest, requestHeaders: Headers = request.headers) {
  const forward = () => {
    const headers = new Headers(requestHeaders);
    const cookie = request.headers.get("cookie");
    if (cookie !== null) headers.set("cookie", cookie);
    return { headers };
  };
  let response = NextResponse.next({ request: forward() });

  if (!publicEnv.supabaseUrl || !publicEnv.supabasePublishableKey) return response;

  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: forward() });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Do not put code between createServerClient and getClaims: it refreshes the token.
  await supabase.auth.getClaims();

  return response;
}
