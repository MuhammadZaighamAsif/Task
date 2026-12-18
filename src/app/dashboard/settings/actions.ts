"use server";

import { revalidatePath } from "next/cache";
import { displayNameSchema } from "@/lib/auth/schemas";
import { getViewer } from "@/lib/entitlements";
import { createClient } from "@/lib/supabase/server";

export type UpdateDisplayNameResult = { ok: true; displayName: string | null } | { ok: false; error: string };

/** Save the signed-in user's display name. The user is verified on the server. */
export async function updateDisplayName(input: string): Promise<UpdateDisplayNameResult> {
  const parsed = displayNameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a valid name." };

  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { ok: false, error: "Sign in to update your profile." };

  const displayName = parsed.data === "" ? null : parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ display_name: displayName }).eq("id", viewer.user.id);
  if (error) return { ok: false, error: "We couldn't save your name. Please try again." };

  // Refresh the dashboard shell (user menu, greeting) that shows the name.
  revalidatePath("/dashboard", "layout");
  return { ok: true, displayName };
}

export type SetWeeklyReportResult = { ok: true; enabled: boolean } | { ok: false; error: string };

/**
 * Turn the weekly data health report email on or off. Turning it on is a Pro
 * feature, checked here on the server (the cron job checks the plan again before
 * every send); turning it off is always allowed.
 */
export async function setWeeklyReport(enabled: boolean): Promise<SetWeeklyReportResult> {
  if (typeof enabled !== "boolean") return { ok: false, error: "Choose on or off." };
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { ok: false, error: "Sign in to change this setting." };
  if (enabled && viewer.plan !== "pro") return { ok: false, error: "The weekly report is part of Pro." };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ weekly_report: enabled }).eq("id", viewer.user.id);
  if (error) return { ok: false, error: "We couldn't save that. Please try again in a moment." };

  revalidatePath("/dashboard/settings");
  return { ok: true, enabled };
}
