/**
 * Tiny sliding-window rate limiter, pure and keyed by a string (an IP).
 *
 * BEST EFFORT ONLY: the counters live in this server instance's memory, so the
 * limit is per instance. On serverless or several instances an abuser gets
 * `limit` requests per instance, and a restart resets everything. It exists to
 * blunt casual abuse of a free endpoint; a shared store (Redis, a database
 * table) or the host's firewall is the next step if abuse appears.
 */

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

export type RateLimiter = {
  check(key: string, now?: number): RateLimitResult;
  /** Number of keys currently tracked (for tests and memory checks). */
  size(): number;
};

export function createRateLimiter({
  limit,
  windowMs,
  maxKeys = 5_000,
}: {
  limit: number;
  windowMs: number;
  /** Memory cap: when exceeded, expired keys are dropped, then the oldest ones. */
  maxKeys?: number;
}): RateLimiter {
  // Map keeps insertion order, so the first key is the least recently added.
  const hits = new Map<string, number[]>();

  function prune(now: number) {
    for (const [key, times] of hits) {
      if (times[times.length - 1] <= now - windowMs) hits.delete(key);
    }
    while (hits.size > maxKeys) {
      const oldest = hits.keys().next().value;
      if (oldest === undefined) break;
      hits.delete(oldest);
    }
  }

  return {
    check(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
      }
      recent.push(now);
      // Re-insert so busy keys count as recently used.
      hits.delete(key);
      hits.set(key, recent);
      if (hits.size > maxKeys) prune(now);
      return { allowed: true, remaining: limit - recent.length, retryAfterSeconds: 0 };
    },
    size: () => hits.size,
  };
}

/** Client address from proxy headers. Best effort: these headers are only trustworthy behind your own proxy. */
export function clientKey(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
