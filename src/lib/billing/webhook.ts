import "server-only";

import type Stripe from "stripe";
import type { createAdminClient } from "@/lib/supabase/admin";
import { describeEvent } from "./events";
import { applySubscriptionToProfile } from "./sync";
import { customerIdOf } from "./plan-mapping";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Act on a verified Stripe event. Resolves when handled or deliberately
 * ignored; throws on unexpected failures so the caller answers 500 and Stripe retries.
 */
export async function processStripeEvent(
  stripe: Stripe,
  admin: AdminClient,
  event: Stripe.Event,
): Promise<{ handled: boolean }> {
  const action = describeEvent(event);
  if (action.kind === "ignore" || !action.subscriptionId) return { handled: false };

  // Always read the latest subscription state: webhooks can arrive out of order.
  const subscription = await stripe.subscriptions.retrieve(action.subscriptionId);
  const customerId = customerIdOf(subscription.customer) ?? action.customerId;
  if (!customerId) return { handled: false };

  const userId = action.userId ?? subscription.metadata?.userId;
  await applySubscriptionToProfile(admin, { userId, customerId, subscription });
  return { handled: true };
}
