import { NextResponse, type NextRequest } from "next/server";
import { isSameOrigin } from "@/lib/auth/origin";
import { deleteAccountSchema } from "@/lib/auth/schemas";
import { getProfile, getViewer } from "@/lib/entitlements";
import { isConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, error: message }, { status });
}

/**
 * Permanently delete the signed-in user's account. Profile and usage rows
 * cascade from auth.users. Requires the user to type their email, and blocks
 * while a Pro subscription is active so billing is never orphaned.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request.headers)) return fail(403, "forbidden", "Cross-site requests are not allowed.");

  const viewer = await getViewer({ verify: true });
  if (!viewer || viewer.isGuest || !viewer.user.email) {
    return fail(401, "unauthorized", "Sign in to manage your account.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "bad_request", "Invalid request.");
  }
  const parsed = deleteAccountSchema.safeParse(body);
  if (!parsed.success || parsed.data.confirmEmail.toLowerCase() !== viewer.user.email.toLowerCase()) {
    return fail(400, "email_mismatch", "Type your email address exactly to confirm.");
  }

  if (!isConfigured.serviceRole()) {
    return fail(503, "unavailable", "Account deletion isn't available right now. Contact support to delete your account.");
  }

  const profile = await getProfile(viewer);
  if (profile.plan === "pro") {
    return fail(409, "active_subscription", "Cancel your Pro subscription in Billing before deleting your account.");
  }

  const { error } = await createAdminClient().auth.admin.deleteUser(viewer.user.id);
  if (error) {
    console.error("[account/delete]", error.message);
    return fail(500, "delete_failed", "We couldn't delete your account. Please try again or contact support.");
  }

  // Clear the now-orphaned session cookies. The user no longer exists, so this may error.
  try {
    await (await createClient()).auth.signOut();
  } catch {
    // ignore
  }
  return NextResponse.json({ ok: true });
}
