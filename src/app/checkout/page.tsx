import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Check, CircleAlert, CreditCard, Lock, ShieldCheck } from "lucide-react";
import { ContinueToPayment } from "@/components/billing/continue-to-payment";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { addInterval, checkoutPath, parseCheckoutParams, TRIAL_DAYS } from "@/lib/billing/checkout-params";
import { formatDate, formatMajorMoney } from "@/lib/billing/format";
import { getProfileExtras, isTrialEligible } from "@/lib/billing/profile-extras";
import { isBillingAvailable } from "@/lib/billing/stripe";
import { getViewer } from "@/lib/entitlements";
import { PRICING } from "@/lib/plans";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ plan?: string | string[]; interval?: string | string[] }>;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-muted/30">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Lock className="size-3.5" aria-hidden /> Secure checkout
          </p>
        </div>
      </header>
      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">{children}</main>
      <footer className="border-t border-border bg-background py-5 text-center text-xs text-muted-foreground">
        Need help? Email{" "}
        <a href={`mailto:${siteConfig.supportEmail}`} className="underline underline-offset-4 hover:text-foreground">
          {siteConfig.supportEmail}
        </a>
      </footer>
    </div>
  );
}

export default async function CheckoutPage({ searchParams }: { searchParams: SearchParams }) {
  const params = parseCheckoutParams(await searchParams);
  if (!params) redirect("/pricing");

  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) {
    redirect(`/login?next=${encodeURIComponent(checkoutPath(params))}`);
  }

  if (viewer.plan === "pro") {
    return (
      <Shell>
        <div className="mx-auto flex max-w-md flex-col items-center gap-5 rounded-xl border border-border bg-card p-8 text-center shadow-xs">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/20">
            <Check className="size-6" aria-hidden />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">You&apos;re already on {siteConfig.plans.pro.name}</h1>
            <p className="text-sm text-muted-foreground">
              Your subscription is active. Manage your plan, payment method and invoices from the billing page.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <Link href="/dashboard/billing" className={cn(buttonVariants(), "h-10 flex-1 text-sm")}>
              Go to billing
            </Link>
            <Link href="/dashboard" className={cn(buttonVariants({ variant: "outline" }), "h-10 flex-1 text-sm")}>
              Dashboard
            </Link>
          </div>
        </div>
      </Shell>
    );
  }

  const { interval } = params;
  const pro = siteConfig.plans.pro;
  const amount = interval === "year" ? PRICING.yearly.amount : PRICING.monthly.amount;
  const price = formatMajorMoney(amount);
  const intervalWord = interval === "year" ? "year" : "month";
  // Read apart from the plan lookup: a missing column means "no trial".
  const trial = isTrialEligible(viewer.plan, await getProfileExtras(viewer.user.id));
  const firstCharge = new Date();
  if (trial) firstCharge.setUTCDate(firstCharge.getUTCDate() + TRIAL_DAYS);
  const renewsOn = formatDate(addInterval(firstCharge, interval));
  const available = isBillingAvailable();
  const email = viewer.user.email ?? "your account";

  const intervalOptions = [
    { value: "month" as const, label: "Monthly" },
    { value: "year" as const, label: "Yearly", hint: PRICING.yearly.note },
  ];

  return (
    <Shell>
      <Link
        href="/pricing"
        className="mb-6 inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to pricing
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-8">
        {/* Order summary */}
        <section aria-labelledby="order-summary" className="flex flex-col gap-6 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <div className="flex flex-col gap-1">
            <h1 id="order-summary" className="text-xl font-semibold tracking-tight">
              Order summary
            </h1>
            <p className="text-sm text-muted-foreground">Review your plan before you pay.</p>
          </div>

          <nav aria-label="Billing interval" className="inline-flex w-fit items-center rounded-lg border border-border bg-muted p-1">
            {intervalOptions.map((option) => {
              const selected = option.value === interval;
              return (
                <Link
                  key={option.value}
                  href={checkoutPath({ plan: "pro", interval: option.value })}
                  aria-current={selected ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    selected
                      ? "bg-background text-foreground shadow-sm ring-1 ring-foreground/10"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                  {option.hint ? (
                    <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">{option.hint}</span>
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-background p-4">
            <div className="space-y-1">
              <p className="font-medium text-foreground">
                {siteConfig.name} {pro.name}
              </p>
              <p className="text-sm text-muted-foreground">
                {interval === "year" ? "Yearly" : "Monthly"} subscription
              </p>
            </div>
            <p className="text-right">
              <span className="text-lg font-semibold tabular-nums">{price}</span>
              <span className="block text-xs text-muted-foreground">per {intervalWord}</span>
            </p>
          </div>

          <div>
            <h2 className="mb-3 text-sm font-medium text-foreground">What&apos;s included</h2>
            <ul className="flex flex-col gap-2.5">
              {pro.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-sm text-foreground">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  {feature}
                </li>
              ))}
            </ul>
          </div>

          <dl className="flex flex-col gap-3 border-t border-border pt-5 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="tabular-nums">{price}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">VAT / taxes</dt>
              <dd className="text-muted-foreground">Calculated at payment</dd>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-3 text-base font-semibold">
              <dt>Billed today</dt>
              <dd className="tabular-nums">{trial ? formatMajorMoney(0) : price}</dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {trial
              ? `Free for ${TRIAL_DAYS} days, no card needed. If you add a card, ${price} is charged on ${renewsOn} and then each ${intervalWord} until you cancel. If you don't, your account returns to Free and nothing is charged.`
              : `Renews automatically each ${intervalWord}, next on ${renewsOn}, until you cancel. Cancel anytime from your billing page.`}
          </p>
        </section>

        {/* Payment */}
        <section aria-labelledby="payment-heading" className="flex h-fit flex-col gap-6 rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-1">
            <h2 id="payment-heading" className="text-xl font-semibold tracking-tight">
              Payment
            </h2>
            <p className="text-sm text-muted-foreground">You&apos;ll enter your card on Stripe&apos;s secure page.</p>
          </div>

          <dl className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
            <dt className="text-xs text-muted-foreground">Account</dt>
            <dd className="mt-0.5 font-medium break-all text-foreground">{email}</dd>
          </dl>

          <ul className="flex flex-col gap-3 text-sm text-muted-foreground">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden />
              Payments are processed by Stripe over an encrypted connection.
            </li>
            <li className="flex items-start gap-2.5">
              <CreditCard className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden />
              Your card details never touch our servers.
            </li>
          </ul>

          {available ? null : (
            <div role="status" className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/50 p-3 text-sm text-muted-foreground">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                <span className="font-medium text-foreground">Payments are not configured in this environment.</span>{" "}
                Add the Stripe keys and price ids to enable checkout.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <ContinueToPayment interval={interval} returnTo="/dashboard/billing" disabled={!available} />
            <Link
              href="/pricing"
              className={cn(buttonVariants({ variant: "ghost" }), "h-10 w-full text-sm text-muted-foreground")}
            >
              Cancel and return to pricing
            </Link>
          </div>

          <div className="flex flex-col items-center gap-1.5 border-t border-border pt-5 text-center text-xs text-muted-foreground">
            <p className="flex items-center gap-1.5">
              <Lock className="size-3" aria-hidden /> Secured by <span className="font-semibold text-foreground">Stripe</span>
            </p>
            <p>Test mode: use card 4242 4242 4242 4242 with any future expiry and any CVC.</p>
          </div>
        </section>
      </div>
    </Shell>
  );
}
