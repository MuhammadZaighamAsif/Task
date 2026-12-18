import Link from "next/link";
import { Check } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { PRICING } from "@/lib/plans";
import { cn } from "@/lib/utils";

function FeatureList({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-6 space-y-3 text-base sm:text-sm">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5 text-foreground">
          <Check className="mt-1 size-4 shrink-0 text-primary dark:text-chart-1" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function PricingTeaser() {
  const { free, pro } = siteConfig.plans;

  return (
    <section id="pricing" aria-labelledby="pricing-teaser-heading" className="scroll-mt-16 border-b border-border bg-muted/30">
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading
          id="pricing-teaser-heading"
          eyebrow="Pricing"
          title="Start free. Upgrade when your data grows."
          description="Try SheetPilot on one spreadsheet at no cost, with no card. Move to Pro when you need more sheets, more rows and more AI messages."
        />
        <div className="mx-auto mt-10 grid max-w-4xl gap-4 sm:mt-14 sm:gap-6 md:grid-cols-2">
          <div className="flex flex-col rounded-2xl border border-border bg-card p-5 sm:p-8">
            <h3 className="text-lg font-semibold text-foreground">{free.name}</h3>
            <p className="mt-1 text-base text-muted-foreground sm:text-sm">{free.description}</p>
            <p className="mt-5 flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">$0</span>
              <span className="text-base text-muted-foreground sm:text-sm">no time limit</span>
            </p>
            <FeatureList items={free.features} />
            <Link
              href="/signup"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-8 h-12 w-full text-base sm:h-11")}
            >
              Get started free
            </Link>
          </div>
          <div className="relative flex flex-col rounded-2xl border border-primary bg-card p-5 shadow-lg shadow-primary/10 ring-1 ring-primary sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold text-foreground">{pro.name}</h3>
              <Badge variant="secondary">{PRICING.yearly.note} yearly</Badge>
            </div>
            <p className="mt-1 text-base text-muted-foreground sm:text-sm">{pro.description}</p>
            <p className="mt-5 flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">
                ${PRICING.monthly.amount}
              </span>
              <span className="text-base text-muted-foreground sm:text-sm">per month</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              or <span className="tabular-nums">${PRICING.yearly.amount}</span> billed yearly. Cancel anytime.
            </p>
            <FeatureList items={pro.features} />
            <Link href="/pricing" className={cn(buttonVariants({ size: "lg" }), "mt-8 h-12 w-full text-base sm:h-11")}>
              See Pro details
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
