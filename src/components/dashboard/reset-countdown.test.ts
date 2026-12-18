import { describe, expect, it } from "vitest";
import { formatResetIn, msUntilNextUtcMidnight, resetsInText } from "./reset-countdown";

describe("msUntilNextUtcMidnight", () => {
  it("counts to the next UTC midnight", () => {
    const now = new Date("2026-12-17T18:48:00Z");
    expect(msUntilNextUtcMidnight(now)).toBe((5 * 60 + 12) * 60_000);
  });

  it("is a full day at exactly midnight", () => {
    expect(msUntilNextUtcMidnight(new Date("2026-12-17T00:00:00Z"))).toBe(86_400_000);
  });

  it("rolls over month and year ends", () => {
    expect(msUntilNextUtcMidnight(new Date("2026-12-31T23:30:00Z"))).toBe(30 * 60_000);
    expect(msUntilNextUtcMidnight(new Date("2027-02-28T22:00:00Z"))).toBe(2 * 3_600_000);
  });
});

describe("formatResetIn", () => {
  it("shows hours and minutes", () => {
    expect(formatResetIn((5 * 60 + 12) * 60_000)).toBe("5h 12m");
  });

  it("drops zero minutes or zero hours", () => {
    expect(formatResetIn(2 * 3_600_000)).toBe("2h");
    expect(formatResetIn(45 * 60_000)).toBe("45m");
  });

  it("rounds partial minutes up and never goes below 1m", () => {
    expect(formatResetIn(61_000)).toBe("2m");
    expect(formatResetIn(500)).toBe("1m");
    expect(formatResetIn(0)).toBe("1m");
  });
});

describe("resetsInText", () => {
  it("builds the sentence", () => {
    expect(resetsInText(new Date("2026-12-17T18:48:00Z"))).toBe("Resets in 5h 12m");
  });
});
