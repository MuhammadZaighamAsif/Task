import { getPlanLimits, type Plan } from "@/lib/plans";

/** Share of the daily allowance at which Free users get a heads-up. */
export const NUDGE_THRESHOLD = 0.8;

/** localStorage key holding the UTC day (YYYY-MM-DD) on which the nudge was dismissed. */
export const NUDGE_STORAGE_KEY = "sheetpilot:usage-nudge-dismissed";

/** Daily limits reset at midnight UTC, so "today" is the UTC date. */
export function utcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** True once `used` is at least 80% of `max` (and there is a limit at all). */
export function isNearLimit(used: number, max: number): boolean {
  return max > 0 && used / max >= NUDGE_THRESHOLD;
}

/** Show only to Free users at or past the threshold, and not after they dismissed it today. */
export function shouldShowNudge(input: { plan: Plan; used: number; max: number; dismissedToday: boolean }): boolean {
  return input.plan === "free" && !input.dismissedToday && isNearLimit(input.used, input.max);
}

/** "12 of 15 used today. Pro gives you 500 a day." */
export function nudgeMessage(used: number, max: number): string {
  const pro = getPlanLimits("pro").daily.npc_message;
  return `${used.toLocaleString("en-US")} of ${max.toLocaleString("en-US")} used today. Pro gives you ${pro.toLocaleString("en-US")} a day.`;
}

export function isDismissedToday(stored: string | null, now: Date = new Date()): boolean {
  return stored === utcDay(now);
}
