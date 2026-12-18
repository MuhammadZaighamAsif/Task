import type { Metadata } from "next";
import { Check, ChevronDown, Lock, Minus, ShieldCheck, XCircle } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { CheckoutNotice } from "@/components/billing/checkout-notice";
import { siteConfig } from "@/config/site";
import { TRIAL_DAYS } from "@/lib/billing/checkout-params";
import { getProfileExtras, isTrialEligible } from "@/lib/billing/profile-extras";
import { getViewer } from "@/lib/entitlements";
import { getPlanLimits, USAGE_LABELS } from "@/lib/plans";
import { PricingPlans, type PricingAccount } from "./pricing-plans";

export const metadata: Metadata = {
  title: "Pricing",
  description: `Start free. Upgrade to ${siteConfig.name} ${siteConfig.plans.pro.name} when you need more. Simple pricing, cancel anytime.`,
};

type Cell = string | boolean;
type Row = { label: string; free: Cell; pro: Cell };

const BILLING_FAQ: { q: string; a: string }[] = [
  {
    q: "How does the free trial work?",
    a: `New accounts can try Pro free for ${TRIAL_DAYS} days with no card. Everything in Pro is unlocked during the trial. If you don't add a card before it ends, your account goes back to Free and nothing is charged. Add a card from the Billing page at any time to keep Pro. Each account gets one trial.`,
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Open the Billing page and choose Manage billing to cancel in a couple of clicks. You keep Pro until the end of the period you've already paid for, and you won't be charged again.",
  },
  {
    q: "Can I get a refund?",
    a: "Cancelling stops future charges but doesn't refund the period you've already paid for. If you were charged by mistake or something went wrong, email us and we'll look at your case.",
  },
  {
    q: "What happens when I cancel?",
    a: "Your account moves back to the free plan at the end of the paid period. Your data stays in your account; only Pro limits and features switch off.",
  },
  {
    q: "Can I switch between monthly and yearly?",
    a: "Yes. Change your billing interval from the billing portal at any time. Stripe prorates the difference automatically.",
  },
  {
    q: "How are payments handled?",
    a: "Securely by Stripe. Your card details go straight to Stripe and never touch our servers. You get an invoice for every payment on your Billing page.",
  },
  {
    q: "Do prices include tax?",
    a: "Any VAT or sales tax that applies to your location is calculated at payment and shown before you confirm.",
  },
  {
    q: "Is this a real payment?",
    a: "Payments run in Stripe test mode. Use card 4242 4242 4242 4242 with any future expiry date and any CVC. No real money moves.",
  },
];

function comparisonRows(): Row[] {
  const free = getPlanLimits("free");
  const pro = getPlanLimits("pro");
  const n = (value: number) => value.toLocaleString("en-US");
  return [
    { label: "Spreadsheets", free: n(free.datasets), pro: n(pro.datasets) },
    { label: "Rows per spreadsheet", free: n(free.rowsPerDataset), pro: n(pro.rowsPerDataset) },
    { label: `${USAGE_LABELS.npc_message} per day`, free: n(free.daily.npc_message), pro: n(pro.daily.npc_message) },
    { label: `${USAGE_LABELS.generation} per day`, free: n(free.daily.generation), pro: n(pro.daily.generation) },
    { label: `${USAGE_LABELS.regeneration} per day`, free: n(free.daily.regeneration), pro: n(pro.daily.regeneration) },
    { label: "Previews before every change, with undo", free: true, pro: true },
    { label: "Export to Excel or CSV", free: true, pro: true },
    { label: "Change history", free: "Recent changes", pro: "Full history" },
    { label: "Fix all health-check issues in one step", free: false, pro: true },
    { label: "Weekly data health report by email", free: false, pro: true },
    { label: "Support", free: "Email", pro: "Priority email" },
  ];
}

function CellValue({ value }: { value: Cell }) {
  if (value === true) {
    return (
      <>
        <Check className="mx-auto size-4 text-primary" aria-hidden />
        <span className="sr-only">Included</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <Minus className="mx-auto size-4 text-muted-foreground/60" aria-hidden />
        <span className="sr-only">Not included</span>
      </>
    );
  }
  return <span className="tabular-nums">{value}</span>;
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const { checkout } = await searchParams;
  const viewer = await getViewer();
  const account: PricingAccount = !viewer || viewer.isGuest ? "visitor" : viewer.plan;
  // Visitors have no account yet, so they have never had a trial. Read apart from the plan lookup.
  const trialEligible =
    !viewer || viewer.isGuest ? true : isTrialEligible(viewer.plan, await getProfileExtras(viewer.user.id));
  const rows = comparisonRows();
  const { free, pro } = siteConfig.plans;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader />
      {checkout === "cancelled" ? <CheckoutNotice /> : null}
      <main id="main-content" className="flex-1">
        <section className="mx-auto w-full max-w-6xl px-4 pt-16 pb-10 text-center sm:px-6 sm:pt-20">
          <p className="text-sm font-medium text-primary">Pricing</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
            Simple pricing that grows with you
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-pretty text-muted-foreground">
            Start on the {free.name} plan at no cost. Upgrade to {pro.name} when you need more. Cancel anytime, no contracts.
          </p>
          {trialEligible && account !== "pro" ? (
            <p className="mx-auto mt-3 max-w-xl text-sm font-medium text-foreground">
              Try {pro.name} free for {TRIAL_DAYS} days. No card needed to start.
            </p>
          ) : null}
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6">
          <PricingPlans account={account} trialEligible={trialEligible} />

          <ul className="mx-auto mt-10 flex max-w-4xl flex-col items-center justify-center gap-x-8 gap-y-3 text-sm text-muted-foreground sm:flex-row">
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4" aria-hidden /> Payments secured by Stripe
            </li>
            <li className="flex items-center gap-2">
              <XCircle className="size-4" aria-hidden /> Cancel anytime
            </li>
            <li className="flex items-center gap-2">
              <Lock className="size-4" aria-hidden /> We never see your card details
            </li>
          </ul>
          <p className="mx-auto mt-4 max-w-xl text-center text-xs text-muted-foreground">
            Payments run in Stripe test mode: use card 4242 4242 4242 4242 with any future expiry and any CVC.
          </p>
        </section>

        <section aria-labelledby="compare-heading" className="border-t border-border bg-muted/30">
          <div className="mx-auto w-full max-w-4xl px-4 py-16 sm:px-6">
            <h2 id="compare-heading" className="text-2xl font-semibold tracking-tight text-foreground">
              Compare plans
            </h2>
            {/* `relative` keeps the table's visually hidden labels (absolutely positioned) inside this scroller. */}
            <div className="relative mt-6 overflow-x-auto rounded-xl border border-border bg-card shadow-xs">
              <table className="w-full min-w-[32rem] border-collapse text-sm">
                <caption className="sr-only">Feature comparison between the {free.name} and {pro.name} plans</caption>
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-left">
                    <th scope="col" className="px-4 py-3 font-medium text-muted-foreground">
                      Feature
                    </th>
                    <th scope="col" className="w-36 px-4 py-3 text-center font-medium text-foreground">
                      {free.name}
                    </th>
                    <th scope="col" className="w-36 px-4 py-3 text-center font-medium text-primary">
                      {pro.name}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label} className="border-b border-border last:border-b-0">
                      <th scope="row" className="px-4 py-3 text-left font-normal text-foreground">
                        {row.label}
                      </th>
                      <td className="px-4 py-3 text-center text-muted-foreground">
                        <CellValue value={row.free} />
                      </td>
                      <td className="px-4 py-3 text-center text-foreground">
                        <CellValue value={row.pro} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section aria-labelledby="billing-faq-heading" className="border-t border-border">
          <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
            <h2 id="billing-faq-heading" className="text-2xl font-semibold tracking-tight text-foreground">
              Billing questions
            </h2>
            <div className="mt-6 divide-y divide-border rounded-xl border border-border bg-card shadow-xs">
              {BILLING_FAQ.map((item) => (
                <details key={item.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 rounded-md text-sm font-medium text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    {item.q}
                    <ChevronDown
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              Still have a question? Email{" "}
              <a href={`mailto:${siteConfig.supportEmail}`} className="text-foreground underline underline-offset-4">
                {siteConfig.supportEmail}
              </a>
              .
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
