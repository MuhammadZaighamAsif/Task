/**
 * Pure mapping from a Stripe webhook event to the action this app takes.
 * Takes a structural type so tests can pass plain objects; `Stripe.Event`
 * is assignable to it.
 */

export type EventLike = {
  id: string;
  type: string;
  data: { object: unknown };
};

export type EventAction = {
  /**
   * activate: checkout finished, fetch the subscription and apply it.
   * update:   subscription created or changed; apply its current status.
   * cancel:   subscription deleted; apply (resolves to free).
   * ignore:   nothing to do.
   */
  kind: "activate" | "update" | "cancel" | "ignore";
  userId?: string;
  customerId?: string;
  subscriptionId?: string;
};

type Obj = Record<string, unknown>;

function asObj(value: unknown): Obj | null {
  return value !== null && typeof value === "object" ? (value as Obj) : null;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** A Stripe reference field is either an id string or an expanded object with `id`. */
function refId(value: unknown): string | undefined {
  return str(value) ?? str(asObj(value)?.id);
}

function metaUserId(metadata: unknown): string | undefined {
  return str(asObj(metadata)?.userId);
}

const IGNORE: EventAction = { kind: "ignore" };

export function describeEvent(event: EventLike): EventAction {
  const object = asObj(event.data?.object);
  if (!object) return IGNORE;

  switch (event.type) {
    case "checkout.session.completed": {
      if (object.mode !== "subscription") return IGNORE;
      const subscriptionId = refId(object.subscription);
      const customerId = refId(object.customer);
      if (!subscriptionId || !customerId) return IGNORE;
      return {
        kind: "activate",
        userId: str(object.client_reference_id) ?? metaUserId(object.metadata),
        customerId,
        subscriptionId,
      };
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscriptionId = str(object.id);
      const customerId = refId(object.customer);
      if (!subscriptionId || !customerId) return IGNORE;
      return {
        kind: event.type === "customer.subscription.deleted" ? "cancel" : "update",
        userId: metaUserId(object.metadata),
        customerId,
        subscriptionId,
      };
    }
    default:
      return IGNORE;
  }
}
