import { describe, expect, it } from "vitest";
import { describeEvent, type EventLike } from "./events";

function event(type: string, object: unknown): EventLike {
  return { id: "evt_1", type, data: { object } };
}

describe("describeEvent", () => {
  it("activates on a completed subscription checkout", () => {
    expect(
      describeEvent(
        event("checkout.session.completed", {
          mode: "subscription",
          client_reference_id: "user-1",
          customer: "cus_1",
          subscription: "sub_1",
        }),
      ),
    ).toEqual({ kind: "activate", userId: "user-1", customerId: "cus_1", subscriptionId: "sub_1" });
  });

  it("accepts expanded customer and subscription objects", () => {
    const action = describeEvent(
      event("checkout.session.completed", {
        mode: "subscription",
        metadata: { userId: "user-2" },
        customer: { id: "cus_2" },
        subscription: { id: "sub_2" },
      }),
    );
    expect(action).toEqual({ kind: "activate", userId: "user-2", customerId: "cus_2", subscriptionId: "sub_2" });
  });

  it("ignores one-off payment checkouts and sessions without a subscription", () => {
    expect(describeEvent(event("checkout.session.completed", { mode: "payment", customer: "c" })).kind).toBe(
      "ignore",
    );
    expect(describeEvent(event("checkout.session.completed", { mode: "subscription", customer: "c" })).kind).toBe(
      "ignore",
    );
  });

  it("maps subscription created and updated to update", () => {
    const object = { id: "sub_1", customer: "cus_1", status: "active", metadata: { userId: "user-1" } };
    for (const type of ["customer.subscription.created", "customer.subscription.updated"]) {
      expect(describeEvent(event(type, object))).toEqual({
        kind: "update",
        userId: "user-1",
        customerId: "cus_1",
        subscriptionId: "sub_1",
      });
    }
  });

  it("maps subscription deleted to cancel, without a userId when metadata is missing", () => {
    expect(
      describeEvent(event("customer.subscription.deleted", { id: "sub_1", customer: "cus_1", metadata: {} })),
    ).toEqual({ kind: "cancel", userId: undefined, customerId: "cus_1", subscriptionId: "sub_1" });
  });

  it("ignores unrelated and malformed events", () => {
    expect(describeEvent(event("invoice.paid", { id: "in_1" })).kind).toBe("ignore");
    expect(describeEvent(event("customer.subscription.updated", { id: "sub_1" })).kind).toBe("ignore");
    expect(describeEvent(event("customer.subscription.updated", null)).kind).toBe("ignore");
  });
});
