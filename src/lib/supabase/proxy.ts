import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";

/**
 * Refresh the Supabase session cookie on every matched request, so Server
 * Components always see a valid session. Authorization is still checked in
 * each page and route handler; this only keeps the session fresh (and reports whether someone is signed in).
 */
export async function updateSession(request: NextRequest): Promise<{ response: NextResponse; signedIn: boolean | null }> {
  const forward = () => {
    // The cookie header is re-synced after a session refresh so Server Components see the new token.
    const headers = new Headers(request.headers);
    const cookie = request.headers.get("cookie");
    if (cookie !== null) headers.set("cookie", cookie);
    return { headers };
  };
  let response = NextResponse.next({ request: forward() });

  if (!publicEnv.supabaseUrl || !publicEnv.supabasePublishableKey) return { response, signedIn: null };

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
  const { data } = await supabase.auth.getClaims();

  // `signedIn` lets the proxy send visitors to /login with the full address they asked for.
  return { response, signedIn: Boolean(data?.claims?.sub) && data?.claims?.is_anonymous !== true };
}
