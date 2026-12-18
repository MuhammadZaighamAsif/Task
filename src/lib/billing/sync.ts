import "server-only";

import type { createAdminClient } from "@/lib/supabase/admin";
import {
  planFromSubscriptionStatus,
  subscriptionHadTrial,
  subscriptionRenewsAtIso,
  subscriptionTrialStartIso,
  type SubscriptionLike,
} from "./plan-mapping";

export { planFromSubscriptionStatus, subscriptionPeriodEndIso, subscriptionRenewsAtIso } from "./plan-mapping";
export type { SubscriptionLike } from "./plan-mapping";

type AdminClient = ReturnType<typeof createAdminClient>;

export type ApplyResult = {
  plan: "free" | "pro";
  /** Number of profile rows that were updated (0 means no matching profile). */
  updated: number;
};

/**
 * Write the subscription state onto the user's profile with the service-role
 * client (plan fields are not writable by users). Matches by `userId` when
 * known, otherwise by `stripe_customer_id`. Throws on database errors so the
 * webhook can answer 500 and Stripe retries.
 */
export async function applySubscriptionToProfile(
  admin: AdminClient,
  input: { userId?: string | null; customerId: string; subscription: SubscriptionLike },
): Promise<ApplyResult> {
  const { userId, customerId, subscription } = input;
  const plan = planFromSubscriptionStatus(subscription.status);

  const patch =
    plan === "pro"
      ? {
          plan,
          stripe_customer_id: customerId,
          stripe_subscription_id: subscription.id,
          plan_renews_at: subscriptionRenewsAtIso(subscription),
        }
      : {
          plan,
          stripe_customer_id: customerId,
          stripe_subscription_id: null,
          plan_renews_at: null,
        };

  let query = admin.from("profiles").update(patch);
  query = userId ? query.eq("id", userId) : query.eq("stripe_customer_id", customerId);

  if (plan === "free") {
    // A late "canceled" event for an old subscription must not downgrade a
    // user who has since started a new one.
    query = query.or(`stripe_subscription_id.eq.${subscription.id},stripe_subscription_id.is.null`);
  }

  const { data, error } = await query.select("id");
  if (error) {
    throw new Error(`Could not update profile plan: ${error.message}`);
  }
  if (subscriptionHadTrial(subscription)) await markTrialUsed(admin, { userId, customerId, subscription });
  return { plan, updated: data?.length ?? 0 };
}

/**
 * Remember that this account has had its trial so it is not offered another.
 * A separate, best-effort write: if the `trial_used_at` column does not exist
 * yet (migration not applied) the plan update above must still stand, so a
 * failure here is logged and swallowed rather than making Stripe retry.
 */
async function markTrialUsed(
  admin: AdminClient,
  input: { userId?: string | null; customerId: string; subscription: SubscriptionLike },
): Promise<void> {
  const { userId, customerId, subscription } = input;
  try {
    const query = admin
      .from("profiles")
      .update({ trial_used_at: subscriptionTrialStartIso(subscription) ?? new Date().toISOString() });
    const { error } = await (userId ? query.eq("id", userId) : query.eq("stripe_customer_id", customerId)).is(
      "trial_used_at",
      null,
    );
    if (error) console.error("[billing] could not record trial use", error.message);
  } catch (error) {
    console.error("[billing] could not record trial use", error instanceof Error ? error.message : "unknown error");
  }
}
