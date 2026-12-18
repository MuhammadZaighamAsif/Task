import { describe, expect, it } from "vitest";
import { addInterval, buildCheckoutSessionParams, checkoutPath, parseCheckoutParams, TRIAL_DAYS } from "./checkout-params";

describe("parseCheckoutParams", () => {
  it("accepts pro with month or year", () => {
    expect(parseCheckoutParams({ plan: "pro", interval: "month" })).toEqual({ plan: "pro", interval: "month" });
    expect(parseCheckoutParams({ plan: "pro", interval: "year" })).toEqual({ plan: "pro", interval: "year" });
  });

  it("defaults a missing interval to year", () => {
    expect(parseCheckoutParams({ plan: "pro" })).toEqual({ plan: "pro", interval: "year" });
  });

  it("rejects unknown plans and intervals", () => {
    expect(parseCheckoutParams({ plan: "enterprise", interval: "year" })).toBeNull();
    expect(parseCheckoutParams({ interval: "year" })).toBeNull();
    expect(parseCheckoutParams({ plan: "pro", interval: "week" })).toBeNull();
  });

  it("uses the first value of repeated params", () => {
    expect(parseCheckoutParams({ plan: ["pro", "x"], interval: ["month", "year"] })).toEqual({
      plan: "pro",
      interval: "month",
    });
  });
});

describe("checkoutPath", () => {
  it("builds the canonical path", () => {
    expect(checkoutPath({ plan: "pro", interval: "month" })).toBe("/checkout?plan=pro&interval=month");
  });
});

describe("addInterval", () => {
  it("adds a month or a year", () => {
    expect(addInterval(new Date("2026-12-17T10:00:00Z"), "month").toISOString().slice(0, 10)).toBe("2027-01-17");
    expect(addInterval(new Date("2026-12-17T10:00:00Z"), "year").toISOString().slice(0, 10)).toBe("2027-12-17");
  });

  it("clamps to the end of shorter months", () => {
    expect(addInterval(new Date("2027-01-31T00:00:00Z"), "month").toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(addInterval(new Date("2028-02-29T00:00:00Z"), "year").toISOString().slice(0, 10)).toBe("2029-02-28");
  });
});

describe("buildCheckoutSessionParams", () => {
  const input = {
    price: "price_1",
    customer: "cus_1",
    userId: "user-1",
    successUrl: "https://app.test/billing/return",
    cancelUrl: "https://app.test/pricing",
  };

  it("builds the plain paid checkout when there is no trial", () => {
    const params = buildCheckoutSessionParams({ ...input, trial: false });
    expect(params).toMatchObject({
      mode: "subscription",
      customer: "cus_1",
      client_reference_id: "user-1",
      line_items: [{ price: "price_1", quantity: 1 }],
      subscription_data: { metadata: { userId: "user-1" } },
    });
    expect(params.subscription_data).not.toHaveProperty("trial_period_days");
    expect(params.subscription_data).not.toHaveProperty("trial_settings");
    expect(params).not.toHaveProperty("payment_method_collection");
  });

  it("starts a card-free 7-day trial that cancels if no card is added", () => {
    const params = buildCheckoutSessionParams({ ...input, trial: true });
    expect(TRIAL_DAYS).toBe(7);
    expect(params.payment_method_collection).toBe("if_required");
    expect(params.subscription_data).toEqual({
      metadata: { userId: "user-1" },
      trial_period_days: 7,
      trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
    });
  });

  it("keeps the user id on the subscription so the webhook can match it", () => {
    for (const trial of [true, false]) {
      expect(buildCheckoutSessionParams({ ...input, trial }).subscription_data?.metadata).toEqual({ userId: "user-1" });
    }
  });
});
