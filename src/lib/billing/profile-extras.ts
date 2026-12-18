import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Plan } from "@/lib/plans";

/**
 * Profile columns added by the trial and weekly-report migration. They are read
 * in their own query, never with the viewer lookup that decides the plan: if
 * the migration is not applied (or the read fails) the plan must stay correct,
 * so any error here just means "no trial offered, reports off".
 */
export type ProfileExtras = {
  /** False when the columns could not be read. */
  available: boolean;
  trialUsedAt: string | null;
  weeklyReport: boolean;
};

export const NO_PROFILE_EXTRAS: ProfileExtras = { available: false, trialUsedAt: null, weeklyReport: false };

type ExtrasRow = { trial_used_at: string | null; weekly_report: boolean | null };

/** Pure: turn a query result into extras. Any error or missing row is "off". */
export function parseProfileExtras(row: ExtrasRow | null | undefined, error: unknown): ProfileExtras {
  if (error || !row) return NO_PROFILE_EXTRAS;
  return { available: true, trialUsedAt: row.trial_used_at ?? null, weeklyReport: row.weekly_report === true };
}

/** A free account that has never had a trial, and whose trial status we could actually read. */
export function isTrialEligible(plan: Plan, extras: ProfileExtras): boolean {
  return plan === "free" && extras.available && extras.trialUsedAt === null;
}

export async function getProfileExtras(userId: string): Promise<ProfileExtras> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("trial_used_at, weekly_report")
      .eq("id", userId)
      .maybeSingle<ExtrasRow>();
    return parseProfileExtras(data, error);
  } catch {
    return NO_PROFILE_EXTRAS;
  }
}
