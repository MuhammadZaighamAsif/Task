const MS_PER_MINUTE = 60_000;

/** Milliseconds from `now` until the next 00:00 UTC (when daily limits reset). Always > 0. */
export function msUntilNextUtcMidnight(now: Date): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return next - now.getTime();
}

/**
 * Plain-language duration, rounded up to the next whole minute:
 * "5h 12m", "2h", "45m". Never shows less than "1m".
 */
export function formatResetIn(ms: number): string {
  const totalMinutes = Math.max(1, Math.ceil(ms / MS_PER_MINUTE));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

/** "Resets in 5h 12m" for the given moment. */
export function resetsInText(now: Date): string {
  return `Resets in ${formatResetIn(msUntilNextUtcMidnight(now))}`;
}
