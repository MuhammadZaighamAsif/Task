import { describe, expect, it } from "vitest";
import { isTrialEligible, NO_PROFILE_EXTRAS, parseProfileExtras } from "./profile-extras";

describe("parseProfileExtras", () => {
  it("reads the trial and report columns", () => {
    expect(parseProfileExtras({ trial_used_at: null, weekly_report: true }, null)).toEqual({
      available: true,
      trialUsedAt: null,
      weeklyReport: true,
    });
    expect(parseProfileExtras({ trial_used_at: "2026-12-01T00:00:00Z", weekly_report: false }, null)).toMatchObject({
      trialUsedAt: "2026-12-01T00:00:00Z",
      weeklyReport: false,
    });
  });

  it("treats any error (for example a missing column) as off", () => {
    expect(parseProfileExtras(null, { message: 'column "trial_used_at" does not exist' })).toBe(NO_PROFILE_EXTRAS);
    expect(parseProfileExtras({ trial_used_at: null, weekly_report: true }, { message: "boom" })).toBe(NO_PROFILE_EXTRAS);
    expect(parseProfileExtras(null, null)).toBe(NO_PROFILE_EXTRAS);
  });
});

describe("isTrialEligible", () => {
  it("offers a trial to free accounts that never had one", () => {
    expect(isTrialEligible("free", { available: true, trialUsedAt: null, weeklyReport: false })).toBe(true);
  });

  it("never offers one after a trial, to Pro, or when the status is unknown", () => {
    expect(isTrialEligible("free", { available: true, trialUsedAt: "2026-12-01T00:00:00Z", weeklyReport: false })).toBe(false);
    expect(isTrialEligible("pro", { available: true, trialUsedAt: null, weeklyReport: false })).toBe(false);
    expect(isTrialEligible("free", NO_PROFILE_EXTRAS)).toBe(false);
  });
});
