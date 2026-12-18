"use client";

import { useAccount } from "@/components/layout/use-account";
import { siteConfig } from "@/config/site";
import { TRIAL_DAYS } from "@/lib/billing/checkout-params";
import { PricingPlans, type PricingAccount } from "./pricing-plans";

/**
 * The pricing page is the same HTML for everyone (served from the CDN cache). What depends on the
 * person, their plan and whether a trial is still on offer, is filled in here, in the browser.
 * Visitors have no account yet, so they have never had a trial.
 */
function useViewerPricing(): { account: PricingAccount; trialEligible: boolean } {
  const account = useAccount();
  if (account.status !== "user") return { account: "visitor", trialEligible: true };
  return { account: account.plan, trialEligible: account.trialEligible };
}

export function PricingTrialNote() {
  const { account, trialEligible } = useViewerPricing();
  if (!trialEligible || account === "pro") return null;
  return (
    <p className="mx-auto mt-3 max-w-xl text-sm font-medium text-foreground">
      Try {siteConfig.plans.pro.name} free for {TRIAL_DAYS} days. No card needed to start.
    </p>
  );
}

export function PricingPlansLive() {
  const { account, trialEligible } = useViewerPricing();
  return <PricingPlans account={account} trialEligible={trialEligible} />;
}
