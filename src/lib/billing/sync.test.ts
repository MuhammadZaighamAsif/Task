import { describe, expect, it, vi } from "vitest";
import { applySubscriptionToProfile } from "./sync";

type Call = { op: string; args: unknown[] };

/** Minimal chainable stand-in for the Supabase query builder. */
function fakeAdmin(
  result: { data: Array<{ id: string }> | null; error: { message: string } | null },
  trialError: { message: string } | null = null,
) {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const op of ["update", "eq", "or"]) {
    builder[op] = (...args: unknown[]) => {
      calls.push({ op, args });
      return builder;
    };
  }
  builder.select = (...args: unknown[]) => {
    calls.push({ op: "select", args });
    return Promise.resolve(result);
  };
  // The trial stamp is a second, awaited query that ends in `.is(...)`.
  builder.is = (...args: unknown[]) => {
    calls.push({ op: "is", args });
    return Promise.resolve({ error: trialError });
  };
  const admin = { from: () => builder } as unknown as Parameters<typeof applySubscriptionToProfile>[0];
  return { admin, calls };
}

const activeSub = {
  id: "sub_1",
  status: "active",
  customer: "cus_1",
  items: { data: [{ current_period_end: 1_900_000_000 }] },
};

describe("applySubscriptionToProfile", () => {
  it("activates Pro by user id", async () => {
    const { admin, calls } = fakeAdmin({ data: [{ id: "user-1" }], error: null });
    const result = await applySubscriptionToProfile(admin, {
      userId: "user-1",
      customerId: "cus_1",
      subscription: activeSub,
    });
    expect(result).toEqual({ plan: "pro", updated: 1 });
    expect(calls[0]).toEqual({
      op: "update",
      args: [
        {
          plan: "pro",
          stripe_customer_id: "cus_1",
          stripe_subscription_id: "sub_1",
          plan_renews_at: new Date(1_900_000_000 * 1000).toISOString(),
        },
      ],
    });
    expect(calls[1]).toEqual({ op: "eq", args: ["id", "user-1"] });
    expect(calls.some((c) => c.op === "or")).toBe(false);
  });

  it("falls back to the customer id and guards downgrades to the same subscription", async () => {
    const { admin, calls } = fakeAdmin({ data: [{ id: "user-1" }], error: null });
    const result = await applySubscriptionToProfile(admin, {
      customerId: "cus_1",
      subscription: { ...activeSub, status: "canceled" },
    });
    expect(result).toEqual({ plan: "free", updated: 1 });
    expect(calls[1]).toEqual({ op: "eq", args: ["stripe_customer_id", "cus_1"] });
    expect(calls[2]).toEqual({
      op: "or",
      args: ["stripe_subscription_id.eq.sub_1,stripe_subscription_id.is.null"],
    });
    expect(calls[0].args[0]).toMatchObject({ plan: "free", stripe_subscription_id: null, plan_renews_at: null });
  });

  it("throws on database errors so the webhook can retry", async () => {
    const { admin } = fakeAdmin({ data: null, error: { message: "boom" } });
    await expect(
      applySubscriptionToProfile(admin, { userId: "u", customerId: "c", subscription: activeSub }),
    ).rejects.toThrow(/boom/);
  });

  describe("trials", () => {
    const trialing = {
      ...activeSub,
      status: "trialing",
      trial_start: 1_800_000_000,
      trial_end: 1_800_604_800,
    };

    it("treats a trial as Pro with the trial end as the renewal date and stamps trial_used_at", async () => {
      const { admin, calls } = fakeAdmin({ data: [{ id: "user-1" }], error: null });
      const result = await applySubscriptionToProfile(admin, { userId: "user-1", customerId: "cus_1", subscription: trialing });
      expect(result).toEqual({ plan: "pro", updated: 1 });
      expect(calls[0].args[0]).toMatchObject({
        plan: "pro",
        stripe_subscription_id: "sub_1",
        plan_renews_at: new Date(1_800_604_800 * 1000).toISOString(),
      });
      const stamp = calls.filter((c) => c.op === "update")[1];
      expect(stamp.args[0]).toEqual({ trial_used_at: new Date(1_800_000_000 * 1000).toISOString() });
      expect(calls.at(-1)).toEqual({ op: "is", args: ["trial_used_at", null] });
    });

    it("does not stamp trial_used_at for a subscription that never had a trial", async () => {
      const { admin, calls } = fakeAdmin({ data: [{ id: "user-1" }], error: null });
      await applySubscriptionToProfile(admin, { userId: "user-1", customerId: "cus_1", subscription: activeSub });
      expect(calls.filter((c) => c.op === "update")).toHaveLength(1);
    });

    it("keeps the plan update when the trial stamp fails (column missing before the migration)", async () => {
      const { admin } = fakeAdmin({ data: [{ id: "user-1" }], error: null }, { message: "column does not exist" });
      const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
      await expect(
        applySubscriptionToProfile(admin, { userId: "user-1", customerId: "cus_1", subscription: trialing }),
      ).resolves.toEqual({ plan: "pro", updated: 1 });
      expect(errors).toHaveBeenCalled();
      errors.mockRestore();
    });
  });
});
