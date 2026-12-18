import type Stripe from "stripe";
import type { BillingInterval } from "./view-models";

/** Length of the card-free Pro trial, offered once per account. */
export const TRIAL_DAYS = 7;

export type CheckoutParams = { plan: "pro"; interval: BillingInterval };

/**
 * Validate `/checkout` query params. A missing interval defaults to yearly;
 * any unknown plan or interval is rejected (returns null).
 */
export function parseCheckoutParams(input: {
  plan?: string | string[] | undefined;
  interval?: string | string[] | undefined;
}): CheckoutParams | null {
  const plan = Array.isArray(input.plan) ? input.plan[0] : input.plan;
  const interval = Array.isArray(input.interval) ? input.interval[0] : input.interval;
  if (plan !== "pro") return null;
  if (interval === undefined || interval === "") return { plan, interval: "year" };
  if (interval === "month" || interval === "year") return { plan, interval };
  return null;
}

export function checkoutPath(params: CheckoutParams): string {
  return `/checkout?plan=${params.plan}&interval=${params.interval}`;
}

/** The date one billing interval after `from` (UTC), clamped to the last day of shorter months. */
export function addInterval(from: Date, interval: BillingInterval): Date {
  const months = interval === "year" ? 12 : 1;
  const day = from.getUTCDate();
  const target = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target;
}

export type CheckoutSessionInput = {
  price: string;
  customer: string;
  userId: string;
  successUrl: string;
  cancelUrl: string;
  /** True only for accounts that have never had a trial. */
  trial: boolean;
};

/**
 * Stripe Checkout Session params for a Pro subscription. With `trial` the
 * customer starts without entering a card (`if_required`), and the
 * subscription is cancelled, not charged, if no card is added by the trial's
 * end. Without it this is the plain paid checkout.
 */
export function buildCheckoutSessionParams(input: CheckoutSessionInput): Stripe.Checkout.SessionCreateParams {
  const { price, customer, userId, successUrl, cancelUrl, trial } = input;
  return {
    mode: "subscription",
    customer,
    client_reference_id: userId,
    line_items: [{ price, quantity: 1 }],
    subscription_data: {
      metadata: { userId },
      ...(trial
        ? {
            trial_period_days: TRIAL_DAYS,
            trial_settings: { end_behavior: { missing_payment_method: "cancel" as const } },
          }
        : {}),
    },
    ...(trial ? { payment_method_collection: "if_required" as const } : {}),
    allow_promotion_codes: true,
    success_url: successUrl,
    cancel_url: cancelUrl,
  };
}
