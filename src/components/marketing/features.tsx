import Link from "next/link";
import {
  ArrowRight,
  Download,
  History,
  MessageSquare,
  Sparkles,
  Stethoscope,
  Table2,
  Upload,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/** Icon names that `siteConfig.features[].icon` may use. Unknown names fall back to Sparkles. */
const ICONS: Record<string, LucideIcon> = { Download, History, MessageSquare, Stethoscope, Table2, Upload };

function iconFor(name: string): LucideIcon {
  return Object.hasOwn(ICONS, name) ? ICONS[name] : Sparkles;
}

/** Wide tiles carry a small illustration; `id` comes from `siteConfig.features`. */
const WIDE_TILES = new Set(["ask", "health"]);

function AskVisual() {
  return (
    <div aria-hidden="true" className="space-y-2 text-[0.8125rem]">
      <p className="ml-auto w-fit max-w-[90%] rounded-xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground">
        Which unpaid invoices are over $500?
      </p>
      <div className="max-w-[90%] rounded-xl rounded-bl-sm border border-border bg-background p-3">
        <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">3 invoices</p>
        <p className="mt-0.5 text-xs text-muted-foreground">Rows where Status is Unpaid and Amount is over 500</p>
      </div>
    </div>
  );
}

function HealthVisual() {
  const findings = [
    { kind: "Duplicate", detail: "Hanif Traders appears twice" },
    { kind: "Empty", detail: "Email is blank on some rows" },
    { kind: "Typo?", detail: "“Lahroe” looks like “Lahore”" },
  ];
  return (
    <ul aria-hidden="true" className="divide-y divide-border rounded-xl border border-border bg-background text-[0.8125rem]">
      {findings.map((item) => (
        <li key={item.kind} className="flex items-center gap-3 px-3 py-2.5">
          <span className="w-[4.5rem] shrink-0 rounded-md bg-muted px-2 py-0.5 text-center text-xs font-medium text-foreground">
            {item.kind}
          </span>
          <span className="min-w-0 truncate text-muted-foreground">{item.detail}</span>
        </li>
      ))}
    </ul>
  );
}

const VISUALS: Record<string, () => ReactNode> = { ask: AskVisual, health: HealthVisual };

export function Features() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading
          id="features-heading"
          eyebrow="Features"
          title="Keep your spreadsheet. Lose the spreadsheet problems."
          description="Look things up, fix things and check things in the data you already have, without writing formulas or risking a bulk edit."
        />
        <ul className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-2 lg:grid-cols-4">
          {siteConfig.features.map((feature) => {
            const Icon = iconFor(feature.icon);
            const wide = WIDE_TILES.has(feature.id);
            const Visual = VISUALS[feature.id];
            return (
              <li
                key={feature.id}
                className={cn(
                  "flex flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40 sm:p-6",
                  wide && "md:col-span-2",
                )}
              >
                <span className="grid size-10 place-items-center rounded-lg border border-border bg-muted/60 text-foreground">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-foreground">{feature.title}</h3>
                <p className="mt-2 text-base leading-relaxed text-muted-foreground sm:text-sm">{feature.description}</p>
                {Visual ? (
                  <div className="mt-5 sm:mt-6">
                    <Visual />
                  </div>
                ) : null}
                {feature.id === "health" ? (
                  <Link
                    href="/health-check"
                    className="mt-4 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-md text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Try the free health check
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
