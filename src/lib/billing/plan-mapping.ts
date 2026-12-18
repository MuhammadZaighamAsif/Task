import type { Plan } from "@/lib/plans";

/** The subset of a Stripe Subscription this app reads. `Stripe.Subscription` satisfies it. */
export type SubscriptionLike = {
  id: string;
  status: string;
  customer: string | { id: string };
  metadata?: Record<string, string> | null;
  /** Unix seconds; set on subscriptions that have (or had) a trial. */
  trial_start?: number | null;
  trial_end?: number | null;
  items?: { data: Array<{ current_period_end?: number | null }> };
};

/**
 * active / trialing -> pro. past_due -> pro as a grace period while Stripe
 * retries the card. Everything else (canceled, unpaid, incomplete, paused...) -> free.
 */
export function planFromSubscriptionStatus(status: string): Plan {
  switch (status) {
    case "active":
    case "trialing":
    case "past_due":
      return "pro";
    default:
      return "free";
  }
}

/** Customer id whether the field is expanded or not. */
export function customerIdOf(customer: string | { id: string } | null | undefined): string | undefined {
  if (!customer) return undefined;
  return typeof customer === "string" ? customer : customer.id;
}

/**
 * Current period end as an ISO timestamp. In recent Stripe API versions the
 * period lives on subscription items, so take the latest item end.
 */
export function subscriptionPeriodEndIso(subscription: Pick<SubscriptionLike, "items">): string | null {
  const ends = (subscription.items?.data ?? [])
    .map((item) => item.current_period_end)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (ends.length === 0) return null;
  return new Date(Math.max(...ends) * 1000).toISOString();
}

function secondsToIso(value: number | null | undefined): string | null {
  return typeof value === "number" && Number.isFinite(value) ? new Date(value * 1000).toISOString() : null;
}

/**
 * When Pro renews or, for a trial, when the trial ends (the first charge or
 * the end of access if no card was added). Falls back to the item period end.
 */
export function subscriptionRenewsAtIso(
  subscription: Pick<SubscriptionLike, "status" | "items" | "trial_end">,
): string | null {
  if (subscription.status === "trialing") {
    const trialEnd = secondsToIso(subscription.trial_end);
    if (trialEnd) return trialEnd;
  }
  return subscriptionPeriodEndIso(subscription);
}

/** True when the subscription was created with a trial (whatever its status is now). */
export function subscriptionHadTrial(subscription: Pick<SubscriptionLike, "trial_start" | "trial_end">): boolean {
  return typeof subscription.trial_start === "number" || typeof subscription.trial_end === "number";
}

/** When the trial began (ISO), or null. */
export function subscriptionTrialStartIso(subscription: Pick<SubscriptionLike, "trial_start">): string | null {
  return secondsToIso(subscription.trial_start);
}
