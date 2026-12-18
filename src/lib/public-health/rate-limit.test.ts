import { describe, expect, it } from "vitest";
import { clientKey, createRateLimiter } from "./rate-limit";

describe("createRateLimiter", () => {
  it("allows up to the limit, then blocks with a retry time", () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: 60_000 });
    expect(limiter.check("a", 0)).toEqual({ allowed: true, remaining: 2, retryAfterSeconds: 0 });
    expect(limiter.check("a", 1_000).remaining).toBe(1);
    expect(limiter.check("a", 2_000).remaining).toBe(0);
    expect(limiter.check("a", 3_000)).toEqual({ allowed: false, remaining: 0, retryAfterSeconds: 57 });
  });

  it("does not count blocked attempts against the window", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 10_000 });
    limiter.check("a", 0);
    limiter.check("a", 5_000);
    expect(limiter.check("a", 10_001).allowed).toBe(true);
  });

  it("tracks keys independently", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(limiter.check("a", 0).allowed).toBe(true);
    expect(limiter.check("b", 0).allowed).toBe(true);
    expect(limiter.check("a", 1).allowed).toBe(false);
  });

  it("slides: old hits expire one by one", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 100 });
    limiter.check("a", 0);
    limiter.check("a", 50);
    expect(limiter.check("a", 99).allowed).toBe(false);
    expect(limiter.check("a", 101).allowed).toBe(true); // the hit at 0 expired
    expect(limiter.check("a", 102).allowed).toBe(false); // 50 and 101 still count
  });

  it("caps memory by dropping expired, then oldest keys", () => {
    const limiter = createRateLimiter({ limit: 5, windowMs: 1_000, maxKeys: 3 });
    for (let i = 0; i < 10; i += 1) limiter.check(`k${i}`, i);
    expect(limiter.size()).toBeLessThanOrEqual(3);
    limiter.check("late", 10_000);
    expect(limiter.size()).toBeLessThanOrEqual(3);
  });
});

describe("clientKey", () => {
  const headers = (h: Record<string, string>) => ({ get: (n: string) => h[n] ?? null });
  it("uses the first forwarded address, then x-real-ip, then a constant", () => {
    expect(clientKey(headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientKey(headers({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientKey(headers({}))).toBe("unknown");
  });
});
