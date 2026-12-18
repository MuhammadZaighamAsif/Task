import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Sign out and send the browser home. POST only (no GET export, so Next
 * answers 405): links, prefetches and cross-site images cannot sign users out.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Even if the auth server is unreachable, send the user home.
  }
  return NextResponse.redirect(new URL("/", request.url), 303);
}
