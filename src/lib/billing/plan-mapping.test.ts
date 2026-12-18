import { describe, expect, it } from "vitest";
import {
  customerIdOf,
  planFromSubscriptionStatus,
  subscriptionHadTrial,
  subscriptionPeriodEndIso,
  subscriptionRenewsAtIso,
} from "./plan-mapping";
import { isSafeRelativePath, safeRelativePath, withQueryParam } from "./paths";

describe("planFromSubscriptionStatus", () => {
  it.each(["active", "trialing", "past_due"])("%s -> pro", (status) => {
    expect(planFromSubscriptionStatus(status)).toBe("pro");
  });

  it.each(["canceled", "unpaid", "incomplete", "incomplete_expired", "paused", "something_new"])(
    "%s -> free",
    (status) => {
      expect(planFromSubscriptionStatus(status)).toBe("free");
    },
  );
});

describe("subscriptionPeriodEndIso", () => {
  it("uses the latest item period end", () => {
    const iso = subscriptionPeriodEndIso({
      items: { data: [{ current_period_end: 1_800_000_000 }, { current_period_end: 1_900_000_000 }] },
    });
    expect(iso).toBe(new Date(1_900_000_000 * 1000).toISOString());
  });

  it("returns null when no item carries a period end", () => {
    expect(subscriptionPeriodEndIso({ items: { data: [{}] } })).toBeNull();
    expect(subscriptionPeriodEndIso({})).toBeNull();
  });
});

describe("subscriptionRenewsAtIso", () => {
  const items = { data: [{ current_period_end: 1_900_000_000 }] };

  it("uses the trial end as the renewal date while trialing", () => {
    expect(subscriptionRenewsAtIso({ status: "trialing", trial_end: 1_800_000_000, items })).toBe(
      new Date(1_800_000_000 * 1000).toISOString(),
    );
  });

  it("uses the period end for paid subscriptions, even ones that once had a trial", () => {
    expect(subscriptionRenewsAtIso({ status: "active", trial_end: 1_800_000_000, items })).toBe(
      new Date(1_900_000_000 * 1000).toISOString(),
    );
  });

  it("falls back to the period end when a trial has no end date", () => {
    expect(subscriptionRenewsAtIso({ status: "trialing", trial_end: null, items })).toBe(
      new Date(1_900_000_000 * 1000).toISOString(),
    );
  });
});

describe("subscriptionHadTrial", () => {
  it("is true when Stripe reports a trial window", () => {
    expect(subscriptionHadTrial({ trial_start: 1_800_000_000, trial_end: 1_800_600_000 })).toBe(true);
    expect(subscriptionHadTrial({ trial_end: 1_800_600_000 })).toBe(true);
  });

  it("is false without one", () => {
    expect(subscriptionHadTrial({ trial_start: null, trial_end: null })).toBe(false);
    expect(subscriptionHadTrial({})).toBe(false);
  });
});

describe("customerIdOf", () => {
  it("handles ids, expanded objects and missing values", () => {
    expect(customerIdOf("cus_1")).toBe("cus_1");
    expect(customerIdOf({ id: "cus_2" })).toBe("cus_2");
    expect(customerIdOf(null)).toBeUndefined();
  });
});

describe("isSafeRelativePath", () => {
  it("accepts same-site paths", () => {
    expect(isSafeRelativePath("/world/abc?x=1#top")).toBe(true);
    expect(isSafeRelativePath("/")).toBe(true);
  });

  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "evil", "", "/a\nb", "javascript:alert(1)"])(
    "rejects %j",
    (value) => {
      expect(isSafeRelativePath(value)).toBe(false);
    },
  );

  it("falls back for unsafe values", () => {
    expect(safeRelativePath("//evil.com", "/dashboard")).toBe("/dashboard");
    expect(safeRelativePath("/play/x", "/dashboard")).toBe("/play/x");
    expect(safeRelativePath(undefined, "/dashboard")).toBe("/dashboard");
  });
});

describe("withQueryParam", () => {
  it("adds and replaces parameters and keeps the hash", () => {
    expect(withQueryParam("/dashboard", "upgraded", "1")).toBe("/dashboard?upgraded=1");
    expect(withQueryParam("/world/1?tab=npcs", "upgraded", "1")).toBe("/world/1?tab=npcs&upgraded=1");
    expect(withQueryParam("/x?upgraded=0#a", "upgraded", "1")).toBe("/x?upgraded=1#a");
  });
});
