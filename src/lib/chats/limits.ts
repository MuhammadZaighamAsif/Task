import type { Plan } from "@/lib/plans";

/**
 * Saved assistant conversations kept per context (one spreadsheet, or the
 * general assistant). Kept here, next to the chat code, rather than in the
 * shared plan limits. Safe to import from client code (it is only a number).
 */
export const CHAT_RETENTION: Record<Plan, number> = { free: 5, pro: 100 };

/** A saved thread may hold about this much serialized JSON (UTF-8 bytes). */
export const MAX_THREAD_BYTES = 200_000;

export function chatRetention(plan: Plan): number {
  return CHAT_RETENTION[plan];
}

/** True when a context already holds as many conversations as the plan keeps. */
export function atRetentionLimit(count: number, plan: Plan): boolean {
  return count >= chatRetention(plan);
}

type Timestamped = { id: string; updatedAt: string };

function time(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Which threads to delete so that only the `keep` most recent remain. The
 * thread that was just written (`protectId`) always survives, even if its
 * timestamp ties with or trails another, so a save never deletes itself.
 */
export function threadsToPrune(threads: readonly Timestamped[], keep: number, protectId?: string): string[] {
  const limit = Math.max(1, Math.floor(keep));
  if (threads.length <= limit) return [];
  const ordered = [...threads].sort((a, b) => {
    if (a.id === protectId) return -1;
    if (b.id === protectId) return 1;
    return time(b.updatedAt) - time(a.updatedAt) || (a.id < b.id ? 1 : -1);
  });
  return ordered.slice(limit).map((t) => t.id);
}
