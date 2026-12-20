import { NextResponse, type NextRequest } from "next/server";
import { isSameOrigin } from "@/lib/auth/origin";
import { signedOutRedirect } from "@/lib/auth/sign-out";
import { createClient } from "@/lib/supabase/server";

/**
 * Sign out of THIS browser and send it home. POST only (no GET export, so Next answers 405): links,
 * prefetches and cross-site images cannot sign people out.
 *
 * The scope is "local" on purpose. Supabase's default ("global") ends the person's sessions on every
 * device, which made this button identical to "Sign out of all devices" in Settings.
 */
export async function POST(request: NextRequest) {
  const home = signedOutRedirect(request.url);
  // A form posted from another site is ignored rather than obeyed; the person still lands home.
  if (isSameOrigin(request.headers)) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // Even if the auth server is unreachable, send the user home.
    }
  }
  const response = NextResponse.redirect(home, 303);
  // The redirect must never be replayed from a cache, or the browser could skip signing out.
  response.headers.set("Cache-Control", "no-store");
  return response;
}
