import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  BookMarked,
  Download,
  History,
  Link2,
  MessageSquare,
  Sparkles,
  Stethoscope,
  Table2,
  Undo2,
  Upload,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/** Icon names that `siteConfig.features[].icon` may use. Unknown names fall back to Sparkles. */
const ICONS: Record<string, LucideIcon> = {
  BarChart3,
  BellRing,
  BookMarked,
  Download,
  History,
  Link2,
  MessageSquare,
  Stethoscope,
  Table2,
  Upload,
};

function iconFor(name: string): LucideIcon {
  return Object.hasOwn(ICONS, name) ? ICONS[name] : Sparkles;
}

/** Wide tiles carry a small illustration; `id` comes from `siteConfig.features`. */
const WIDE_TILES = new Set(["ask", "health", "charts", "alerts", "export", "history"]);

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

/** Made-up monthly revenue, drawn as plain CSS bars so the tile needs no chart code or images. */
const BARS = [
  { month: "Jul", value: 46 },
  { month: "Aug", value: 58 },
  { month: "Sep", value: 52 },
  { month: "Oct", value: 71 },
  { month: "Nov", value: 84 },
  { month: "Dec", value: 96 },
];

function ChartsVisual() {
  return (
    <div aria-hidden="true" className="rounded-xl border border-border bg-background p-3 text-[0.8125rem]">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs font-medium text-foreground">Revenue by month</p>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[0.6875rem] font-medium text-muted-foreground">
          Pinned to sheet
        </span>
      </div>
      <div className="mt-3 flex h-24 items-end gap-2">
        {BARS.map((bar, index) => (
          <div key={bar.month} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5">
            <div
              className={cn("w-full rounded-t-md", index === BARS.length - 1 ? "bg-primary" : "bg-primary/30")}
              style={{ height: `${bar.value}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2 text-[0.6875rem] text-muted-foreground">
        {BARS.map((bar) => (
          <span key={bar.month} className="min-w-0 flex-1 text-center">
            {bar.month}
          </span>
        ))}
      </div>
    </div>
  );
}

function AlertsVisual() {
  return (
    <div aria-hidden="true" className="space-y-2 text-[0.8125rem]">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">Total owed</p>
          <p className="truncate text-xs text-muted-foreground">Flag it when it is above 5,000</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-foreground tabular-nums">6,240</p>
          <p className="text-xs font-medium text-destructive">Tripped</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">Open orders</p>
          <p className="truncate text-xs text-muted-foreground">Flag it when it is above 40</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-foreground tabular-nums">27</p>
          <p className="text-xs font-medium text-chart-3">OK</p>
        </div>
      </div>
    </div>
  );
}

function ExportVisual() {
  return (
    <ul aria-hidden="true" className="grid grid-cols-3 gap-2 text-[0.8125rem]">
      {[
        { format: ".xlsx", note: "Excel" },
        { format: ".csv", note: "Any tool" },
        { format: ".pdf", note: "Report" },
      ].map((item) => (
        <li key={item.format} className="rounded-xl border border-border bg-background px-3 py-4 text-center">
          <p className="text-lg font-semibold tracking-tight text-foreground">{item.format}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{item.note}</p>
        </li>
      ))}
    </ul>
  );
}

function HistoryVisual() {
  const entries = [
    { when: "Today, 10:42", what: "Marked 3 invoices Overdue", undo: true },
    { when: "Today, 09:15", what: "Edited Amount on Row 12" },
  ];
  return (
    <ul aria-hidden="true" className="divide-y divide-border rounded-xl border border-border bg-background text-[0.8125rem]">
      {entries.map((entry) => (
        <li key={entry.what} className="flex items-center gap-3 px-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-foreground">{entry.what}</span>
            <span className="block text-xs text-muted-foreground">{entry.when}</span>
          </span>
          {entry.undo ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-xs font-medium text-foreground">
              <Undo2 className="size-3.5" aria-hidden="true" />
              Undo
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const VISUALS: Record<string, () => ReactNode> = {
  ask: AskVisual,
  health: HealthVisual,
  charts: ChartsVisual,
  alerts: AlertsVisual,
  export: ExportVisual,
  history: HistoryVisual,
};

export function Features() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading
          id="features-heading"
          eyebrow="Features"
          title="Keep your spreadsheet. Lose the spreadsheet problems."
          description="Look things up, chart them, watch them and share them from the data you already have, without writing formulas or risking a bulk edit."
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
                  "sp-reveal group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-6",
                  wide && "md:col-span-2",
                )}
              >
                <span aria-hidden="true" className="pointer-events-none absolute -top-16 -right-16 size-40 rounded-full bg-primary/10 opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100 motion-reduce:transition-none" />
                <span className="grid size-11 place-items-center rounded-xl border border-primary/15 bg-gradient-to-br from-primary/15 to-chart-3/15 text-primary shadow-sm dark:text-foreground">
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
