import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarClock, CreditCard, Sparkles, TriangleAlert } from "lucide-react";
import { CheckoutNotice } from "@/components/billing/checkout-notice";
import { InvoicesTable } from "@/components/billing/invoices-table";
import { StatusBadge } from "@/components/billing/status-badge";
import { PageHeader } from "@/components/dashboard/page-header";
import { ManageBillingButton } from "@/components/paywall/manage-billing-button";
import { UpgradedToast } from "@/components/paywall/upgraded-toast";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { siteConfig } from "@/config/site";
import { getBillingAccountIds, getBillingOverview, INVOICE_LIMIT } from "@/lib/billing/account";
import { TRIAL_DAYS } from "@/lib/billing/checkout-params";
import { formatDate, formatMoney, intervalSuffix } from "@/lib/billing/format";
import { getProfileExtras, isTrialEligible } from "@/lib/billing/profile-extras";
import { isBillingAvailable } from "@/lib/billing/stripe";
import { describeSubscriptionStatus } from "@/lib/billing/view-models";
import { getProfile, getViewer } from "@/lib/entitlements";
import { PRICING } from "@/lib/plans";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Billing" };

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium text-foreground">{children}</dd>
    </div>
  );
}

export default async function BillingPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) redirect("/login?next=/dashboard/billing");

  const profile = await getProfile(viewer);
  const ids = await getBillingAccountIds(viewer.user.id);
  const overview = await getBillingOverview(ids.customerId, ids.subscriptionId);

  const isPro = profile.plan === "pro";
  // Read apart from the plan: a missing column means "no trial offered", never "not Pro".
  const trialEligible = isTrialEligible(profile.plan, await getProfileExtras(viewer.user.id));
  const planName = isPro ? siteConfig.plans.pro.name : siteConfig.plans.free.name;
  const subscription = overview.subscription;

  // Stripe is the source of truth for status; fall back to the profile when it can't be read.
  const status = isPro
    ? (subscription?.statusInfo ??
      describeSubscriptionStatus({ status: "active", periodEndIso: profile.planRenewsAt }))
    : null;
  const renewalIso = subscription?.currentPeriodEnd ?? profile.planRenewsAt;
  const interval = subscription?.interval ?? null;

  let priceLabel: string;
  if (!isPro) {
    priceLabel = formatMoney(0, "usd");
  } else if (subscription?.amountLabel) {
    priceLabel = subscription.amountLabel;
  } else {
    priceLabel = "—";
  }

  const billingAvailable = isBillingAvailable();
  const renewalLabel = subscription?.cancelAtPeriodEnd ? "Access ends" : subscription?.trialing ? "Trial ends on" : "Renews on";
  const pastDue = status?.tone === "danger";
  const trialNeedsCard = Boolean(subscription?.trialing && subscription.needsCard);

  return (
    <div className="flex flex-col gap-8">
      <UpgradedToast />
      <CheckoutNotice />
      <PageHeader icon={CreditCard} title="Billing" description="Manage your plan, payment method and invoices." />

      {/* Current plan */}
      <Card>
        <CardHeader>
          <CardTitle>Current plan</CardTitle>
          <CardDescription>
            {isPro ? status?.detail : `You're on the ${planName} plan. Upgrade any time to raise your limits.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
                <Sparkles className="size-5" aria-hidden />
              </span>
              <div className="space-y-1">
                <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground">
                  {siteConfig.name} {planName}
                  {status ? (
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">Free</StatusBadge>
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  {isPro ? siteConfig.plans.pro.description : siteConfig.plans.free.description}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {isPro ? (
                <ManageBillingButton variant={pastDue ? "default" : "outline"} className="h-9">
                  {pastDue ? "Update payment method" : "Update card or cancel"}
                </ManageBillingButton>
              ) : (
                <Link href="/checkout?plan=pro&interval=year" className={cn(buttonVariants(), "h-9 px-4")}>
                  <Sparkles aria-hidden />{" "}
                  {trialEligible ? `Start ${TRIAL_DAYS}-day free trial` : `Upgrade to ${siteConfig.plans.pro.name}`}
                </Link>
              )}
            </div>
          </div>

          <dl className="grid gap-5 border-t border-border pt-5 sm:grid-cols-3">
            <Detail label="Price">
              <span className="tabular-nums">{priceLabel}</span>
              {isPro && interval ? (
                <span className="ml-1 font-normal text-muted-foreground">{intervalSuffix(interval)}</span>
              ) : null}
              {!isPro ? <span className="ml-1 font-normal text-muted-foreground">forever</span> : null}
            </Detail>
            <Detail label="Status">{status ? status.label : "Free plan"}</Detail>
            <Detail label={isPro ? renewalLabel : "Renewal"}>
              {isPro ? formatDate(renewalIso) : "Doesn’t renew"}
            </Detail>
          </dl>

          {pastDue ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>Your last payment didn&apos;t go through. Update your card to keep your {planName} access.</p>
            </div>
          ) : null}

          {trialNeedsCard ? (
            <div role="status" className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <p className="text-foreground">
                {status?.detail} Without a card, your account goes back to Free when the trial ends.
              </p>
              <ManageBillingButton variant="default" className="h-9 shrink-0">
                Add a card
              </ManageBillingButton>
            </div>
          ) : null}

          {!isPro ? (
            <p className="text-sm text-muted-foreground">
              {trialEligible ? `Try Pro free for ${TRIAL_DAYS} days, no card needed. ` : ""}
              {PRICING.yearly.note} with yearly billing: {formatMoney(PRICING.yearly.amount * 100, "usd", { trimZeroDecimals: true })}{" "}
              a year, or {formatMoney(PRICING.monthly.amount * 100, "usd", { trimZeroDecimals: true })} a month.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {isPro && !billingAvailable ? (
        <p role="status" className="rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          Payments are not configured in this environment, so payment details and invoices can&apos;t be loaded.
        </p>
      ) : null}
      {overview.partial ? (
        <p role="status" className="rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          Some billing details couldn&apos;t be loaded from Stripe right now. Refresh in a moment to try again.
        </p>
      ) : null}

      {/* Payment method */}
      <Card>
        <CardHeader>
          <CardTitle>Payment method</CardTitle>
          <CardDescription>The card used for your subscription.</CardDescription>
        </CardHeader>
        <CardContent>
          {overview.paymentMethod ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-12 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                  <CreditCard className="size-5" aria-hidden />
                </span>
                <div className="space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    {overview.paymentMethod.brandLabel} ending in{" "}
                    <span className="tabular-nums">{overview.paymentMethod.last4}</span>
                    {overview.paymentMethod.expired ? <StatusBadge tone="danger">Expired</StatusBadge> : null}
                  </p>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CalendarClock className="size-3.5" aria-hidden />
                    Expires <span className="tabular-nums">{overview.paymentMethod.expiry}</span>
                  </p>
                </div>
              </div>
              <ManageBillingButton variant="outline" className="h-9">
                Update
              </ManageBillingButton>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-6 py-8 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <CreditCard className="size-5" aria-hidden />
              </span>
              <p className="text-sm font-medium text-foreground">No payment method on file</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {isPro
                  ? "We couldn't find a card for your subscription."
                  : "Your card is saved securely by Stripe when you upgrade."}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Invoices */}
      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
          <CardDescription>Your last {INVOICE_LIMIT} invoices, newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          <InvoicesTable invoices={overview.invoices} />
        </CardContent>
      </Card>
    </div>
  );
}
