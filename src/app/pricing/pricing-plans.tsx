"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { ManageBillingButton } from "@/components/paywall/manage-billing-button";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { authHref } from "@/lib/auth/redirect";
import { TRIAL_DAYS } from "@/lib/billing/checkout-params";
import { formatMajorMoney } from "@/lib/billing/format";
import { PRICING } from "@/lib/plans";
import { cn } from "@/lib/utils";

export type PricingAccount = "visitor" | "free" | "pro";
type Interval = "month" | "year";

function FeatureList({ items, accent = false }: { items: readonly string[]; accent?: boolean }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
          <Check className={cn("mt-0.5 size-4 shrink-0", accent ? "text-primary" : "text-muted-foreground")} aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function IntervalSwitch({ value, onChange }: { value: Interval; onChange: (value: Interval) => void }) {
  const options: { value: Interval; label: string; hint?: string }[] = [
    { value: "month", label: "Monthly" },
    { value: "year", label: "Yearly", hint: PRICING.yearly.note },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Billing interval"
      className="inline-flex items-center rounded-lg border border-border bg-muted p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-h-9 items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              selected
                ? "bg-background text-foreground shadow-sm ring-1 ring-foreground/10"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
            {option.hint ? (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{option.hint}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function PricingPlans({ account, trialEligible = false }: { account: PricingAccount; trialEligible?: boolean }) {
  const [interval, setInterval] = useState<Interval>("year");
  const { free, pro } = siteConfig.plans;

  const proAmount = interval === "year" ? PRICING.yearly.amount : PRICING.monthly.amount;
  const perMonthWhenYearly = PRICING.yearly.amount / 12;

  const checkoutHref = `/checkout?plan=pro&interval=${interval}`;
  const proHref = account === "visitor" ? authHref("/signup", { next: checkoutHref, upgrade: true }) : checkoutHref;

  return (
    <div className="flex flex-col items-center gap-8">
      <IntervalSwitch value={interval} onChange={setInterval} />

      <div className="grid w-full max-w-4xl gap-6 md:grid-cols-2">
        {/* Free */}
        <section aria-labelledby="plan-free" className="flex flex-col gap-6 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <div className="flex flex-col gap-1.5">
            <h2 id="plan-free" className="text-lg font-semibold tracking-tight">
              {free.name}
            </h2>
            <p className="text-sm text-muted-foreground">{free.description}</p>
          </div>
          <p className="flex items-baseline gap-1.5">
            <span className="text-4xl font-semibold tracking-tight tabular-nums">{formatMajorMoney(0)}</span>
            <span className="text-sm text-muted-foreground">forever</span>
          </p>
          <div className="h-px bg-border" />
          <FeatureList items={free.features} />
          <div className="mt-auto flex flex-col gap-3 pt-2">
            {account === "free" ? (
              <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Check className="size-4 text-primary" aria-hidden /> Current plan
              </p>
            ) : null}
            {account === "pro" ? (
              <p className="text-sm text-muted-foreground">Included with {pro.name}.</p>
            ) : (
              <Link
                href={account === "free" ? "/dashboard" : "/signup"}
                className={cn(buttonVariants({ variant: "outline" }), "h-10 w-full text-sm")}
              >
                {account === "free" ? "Go to dashboard" : "Get started free"}
              </Link>
            )}
          </div>
        </section>

        {/* Pro */}
        <section
          aria-labelledby="plan-pro"
          className="relative flex flex-col gap-6 rounded-xl border border-primary bg-card p-6 shadow-sm ring-1 ring-primary sm:p-8"
        >
          <span className="absolute -top-3 left-6 inline-flex h-6 items-center rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground sm:left-8">
            Recommended
          </span>
          <div className="flex flex-col gap-1.5">
            <h2 id="plan-pro" className="text-lg font-semibold tracking-tight">
              {pro.name}
            </h2>
            <p className="text-sm text-muted-foreground">{pro.description}</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="flex items-baseline gap-1.5">
              <span className="text-4xl font-semibold tracking-tight tabular-nums" aria-live="polite">
                {formatMajorMoney(proAmount)}
              </span>
              <span className="text-sm text-muted-foreground">/ {interval === "year" ? "year" : "month"}</span>
            </p>
            <p className="min-h-5 text-sm text-muted-foreground">
              {interval === "year"
                ? `${formatMajorMoney(perMonthWhenYearly)} a month, billed yearly.`
                : `Billed monthly. Switch to yearly and ${PRICING.yearly.note.toLowerCase()}.`}
            </p>
          </div>
          <div className="h-px bg-border" />
          <FeatureList items={pro.features} accent />

          <div className="mt-auto flex flex-col gap-3 pt-2">
            {account === "pro" ? (
              <>
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Check className="size-4 text-primary" aria-hidden /> Current plan
                </p>
                <ManageBillingButton className="h-10 w-full text-sm" />
              </>
            ) : (
              <Link href={proHref} className={cn(buttonVariants(), "h-10 w-full text-sm")}>
                {trialEligible ? `Start ${TRIAL_DAYS}-day free trial` : `Upgrade to ${pro.name}`}
              </Link>
            )}
            {account !== "pro" && trialEligible ? (
              <p className="text-center text-xs text-muted-foreground">
                No card needed. Without one, you&apos;re back on Free after {TRIAL_DAYS} days.
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
