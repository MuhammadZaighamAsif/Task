import { describe, expect, it } from "vitest";
import { isDismissedToday, isNearLimit, nudgeMessage, shouldShowNudge, utcDay } from "./usage-nudge-model";

describe("isNearLimit", () => {
  it("starts at exactly 80%", () => {
    expect(isNearLimit(11, 15)).toBe(false); // 73%
    expect(isNearLimit(12, 15)).toBe(true); // 80%
    expect(isNearLimit(15, 15)).toBe(true);
    expect(isNearLimit(20, 15)).toBe(true);
  });

  it("is never true without a limit", () => {
    expect(isNearLimit(0, 0)).toBe(false);
    expect(isNearLimit(5, 0)).toBe(false);
  });
});

describe("shouldShowNudge", () => {
  const base = { plan: "free" as const, used: 12, max: 15, dismissedToday: false };

  it("shows for Free users at 80%", () => {
    expect(shouldShowNudge(base)).toBe(true);
  });

  it("never shows to Pro", () => {
    expect(shouldShowNudge({ ...base, plan: "pro", used: 500, max: 500 })).toBe(false);
  });

  it("stays hidden below the threshold and after dismissal", () => {
    expect(shouldShowNudge({ ...base, used: 5 })).toBe(false);
    expect(shouldShowNudge({ ...base, dismissedToday: true })).toBe(false);
  });
});

describe("nudgeMessage", () => {
  it("states usage and what Pro offers", () => {
    expect(nudgeMessage(12, 15)).toBe("12 of 15 used today. Pro gives you 500 a day.");
  });
});

describe("dismissal by day", () => {
  it("is keyed to the UTC date", () => {
    const now = new Date("2026-12-18T23:59:00Z");
    expect(utcDay(now)).toBe("2026-12-18");
    expect(isDismissedToday("2026-12-18", now)).toBe(true);
    expect(isDismissedToday("2026-12-17", now)).toBe(false);
    expect(isDismissedToday(null, now)).toBe(false);
  });

  it("expires at the next UTC day", () => {
    expect(isDismissedToday("2026-12-18", new Date("2026-12-19T00:00:01Z"))).toBe(false);
  });
});
