import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { isAdminEmail } from "@/lib/admin/config";
import { serverEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type AdminUser = { id: string; email: string };

/**
 * The one gate for everything under /admin. Call it first in every admin page, route handler and data
 * loader: a layout alone is not enough, because layouts do not run again on client-side navigation.
 *
 * - Not signed in (or a guest): sent to sign in, then back.
 * - Signed in but not on the ADMIN_EMAILS list, or the email is not confirmed: a plain 404, so the area
 *   does not announce itself.
 * The identity is checked with the Auth server (not just the cookie's token), once per request.
 */
export const requireAdmin = cache(async (): Promise<AdminUser> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || user.is_anonymous) redirect("/login?next=/admin");
  if (!user.email || !user.email_confirmed_at || !isAdminEmail(user.email, serverEnv.adminEmails())) notFound();
  return { id: user.id, email: user.email };
});
