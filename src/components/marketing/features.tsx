"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  BookMarked,
  Copy,
  Download,
  History,
  Link2,
  MessageSquare,
  Play,
  Sparkles,
  Stethoscope,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/** Icon names that `siteConfig.features[].icon` may use. Unknown names fall back to Sparkles. */
const ICONS: Record<string, LucideIcon> = { BarChart3, BellRing, BookMarked, Download, History, Link2, MessageSquare, Stethoscope };

/** Renders a feature's icon by name (a static lookup, so no component is created during render). */
function FeatureIcon({ name, className }: { name: string; className?: string }) {
  const Icon = Object.hasOwn(ICONS, name) ? ICONS[name] : Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}

function AskVisual() {
  return (
    <div className="space-y-3 text-sm">
      <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-primary-foreground">
        Which unpaid invoices are over $500?
      </p>
      <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-border bg-background p-4">
        <p className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">3 invoices</p>
        <p className="mt-1 text-sm text-muted-foreground">Rows where Status is Unpaid and Amount is over 500</p>
      </div>
    </div>
  );
}

function HealthVisual() {
  const findings = [
    { kind: "Duplicate", detail: "Hanif Traders appears twice" },
    { kind: "Empty", detail: "Email is blank on 4 rows" },
    { kind: "Typo?", detail: "“Lahroe” looks like “Lahore”" },
    { kind: "Format", detail: "2 dates are written as text" },
  ];
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-background text-sm">
      {findings.map((item) => (
        <li key={item.kind} className="flex items-center gap-3 px-4 py-3">
          <span className="w-20 shrink-0 rounded-md bg-muted px-2 py-0.5 text-center text-xs font-medium text-foreground">
            {item.kind}
          </span>
          <span className="min-w-0 truncate text-muted-foreground">{item.detail}</span>
          <span className="ml-auto shrink-0 text-xs font-medium text-primary">Fix</span>
        </li>
      ))}
    </ul>
  );
}

/** Made-up monthly revenue, drawn as plain CSS bars. */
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
    <div className="rounded-xl border border-border bg-background p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-medium text-foreground">Revenue by month</p>
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
          Pinned to sheet
        </span>
      </div>
      <div className="mt-4 flex h-32 items-end gap-2 sm:h-40">
        {BARS.map((bar, index) => (
          <div
            key={bar.month}
            className={cn("min-w-0 flex-1 rounded-t-md", index === BARS.length - 1 ? "bg-primary" : "bg-primary/25")}
            style={{ height: `${bar.value}%` }}
          />
        ))}
      </div>
      <div className="mt-2 flex gap-2 text-xs text-muted-foreground">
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
    <div className="space-y-2.5 text-sm">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">Total owed</p>
          <p className="truncate text-xs text-muted-foreground">Flag it when it is above 5,000</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-foreground tabular-nums">6,240</p>
          <p className="text-xs font-medium text-destructive">Tripped · emailed</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">Open orders</p>
          <p className="truncate text-xs text-muted-foreground">Flag it when it is above 40</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-foreground tabular-nums">27</p>
          <p className="text-xs font-medium text-muted-foreground">OK</p>
        </div>
      </div>
    </div>
  );
}

function ShareVisual() {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-background p-4 text-sm">
      <p className="font-medium text-foreground">Read-only link</p>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-xs text-muted-foreground">
          /s/x7Kq2mP9…
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground">
          <Copy className="size-3.5" />
          Copy
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs">
        <span className="text-muted-foreground">Anyone with the link can view. Nobody can edit.</span>
        <span className="shrink-0 font-medium text-foreground">Turn off</span>
      </div>
    </div>
  );
}

function RecipesVisual() {
  const recipes = ["Weekly unpaid total", "Low stock check", "Sales by city this month"];
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-background text-sm">
      {recipes.map((name) => (
        <li key={name} className="flex items-center gap-3 px-4 py-3">
          <BookMarked className="size-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate text-foreground">{name}</span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs font-medium text-foreground">
            <Play className="size-3" />
            Run
          </span>
        </li>
      ))}
    </ul>
  );
}

function HistoryVisual() {
  const entries = [
    { when: "Today, 10:42", what: "Marked 3 invoices Overdue", undo: true },
    { when: "Today, 09:15", what: "Edited Amount on row 12", undo: true },
    { when: "Yesterday", what: "Imported invoices.xlsx" },
  ];
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-background text-sm">
      {entries.map((entry) => (
        <li key={entry.what} className="flex items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-foreground">{entry.what}</span>
            <span className="block text-xs text-muted-foreground">{entry.when}</span>
          </span>
          {entry.undo ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs font-medium text-foreground">
              <Undo2 className="size-3.5" />
              Undo
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function ExportVisual() {
  return (
    <ul className="grid grid-cols-3 gap-3 text-sm">
      {[
        { format: ".xlsx", note: "Excel" },
        { format: ".csv", note: "Any tool" },
        { format: ".pdf", note: "Report" },
      ].map((item) => (
        <li key={item.format} className="rounded-xl border border-border bg-background px-3 py-6 text-center">
          <p className="text-2xl font-semibold tracking-tight text-foreground">{item.format}</p>
          <p className="mt-1 text-xs text-muted-foreground">{item.note}</p>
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
  share: ShareVisual,
  recipes: RecipesVisual,
  history: HistoryVisual,
  export: ExportVisual,
};

/** Only features with a visual get a tab; upload and the table are covered by "How it works" and the hero. */
const TABS = siteConfig.features.filter((feature) => Object.hasOwn(VISUALS, feature.id));

/** Each feature gets its own soft tone: the panel and its icon take the colour of the selected tab. */
const TONES = ["tone-blue", "tone-green", "tone-violet", "tone-amber", "tone-rose"] as const;
const toneFor = (index: number) => TONES[index % TONES.length];

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * One frame for every feature: pick one on the left (a row of chips on phones) and see it on the right.
 * A standard ARIA tablist: arrow keys, Home and End move between tabs.
 *
 * Autoplay: while at least half the section is on screen, the active tab's bar fills and the next feature opens when
 * it finishes. Hovering pauses it; choosing a tab stops it for good; it never runs with reduced motion.
 */
export function Features() {
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [userPicked, setUserPicked] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  );
  const sectionRef = useRef<HTMLElement>(null);
  const tablistRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();
  const feature = TABS[active];
  const Visual = VISUALS[feature.id];
  const autoplay = !userPicked && !reducedMotion;
  const running = autoplay && inView && !hovering;

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /** On phones the tabs are a scrolling row: slide it (and only it, never the page) so the active chip shows. */
  function revealTab(index: number) {
    const row = tablistRef.current;
    const tab = tabRefs.current[index];
    if (!row || !tab || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: tab.offsetLeft - row.offsetLeft - 16, behavior: reducedMotion ? "auto" : "smooth" });
  }

  function advance() {
    const next = (active + 1) % TABS.length;
    setActive(next);
    revealTab(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = TABS.length - 1;
    const next =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? active === last
          ? 0
          : active + 1
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? active === 0
            ? last
            : active - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    select(next);
    tabRefs.current[next]?.focus();
  }

  /** A tab chosen by the visitor: show it and stop the autoplay. */
  function select(index: number) {
    setActive(index);
    setUserPicked(true);
    revealTab(index);
  }

  return (
    <section ref={sectionRef} id="features" aria-labelledby="features-heading" className="sp-page scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-6xl sp-frame px-4 sm:px-6">
        <SectionHeading
          id="features-heading"
          eyebrow="Features"
          title="Everything your spreadsheet should already do."
          tail="No formulas needed."
        />
        <div
          className="mt-10 grid gap-4 lg:mt-12 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-6"
          onPointerEnter={() => setHovering(true)}
          onPointerLeave={() => setHovering(false)}
        >
          <div
            ref={tablistRef}
            role="tablist"
            aria-label="Features"
            aria-orientation="vertical"
            onKeyDown={onKeyDown}
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
          >
            {TABS.map((tab, index) => {
              const selected = index === active;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`${baseId}-panel`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => select(index)}
                  className={cn(
                    toneFor(index),
                    "relative flex shrink-0 items-center gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none lg:py-3",
                    selected
                      ? "border-border bg-card text-foreground shadow-card"
                      : "border-transparent text-muted-foreground hover:bg-card/70 hover:text-foreground max-lg:bg-card/60",
                  )}
                >
                  <FeatureIcon name={tab.icon} className={cn("size-4 shrink-0", selected ? "sp-tone-text" : "")} />
                  {tab.title}
                  {selected && autoplay ? (
                    <span
                      key={active}
                      aria-hidden="true"
                      onAnimationEnd={advance}
                      style={{ animationPlayState: running ? "running" : "paused" }}
                      className="sp-progress absolute inset-x-0 bottom-0 h-0.5 bg-[var(--t-solid)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`${baseId}-panel`}
            aria-labelledby={`${baseId}-tab-${feature.id}`}
            className={cn(toneFor(active), "grid min-w-0 gap-6 rounded-2xl border sp-tone p-5 shadow-card sm:p-8 lg:min-h-[24rem] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-10")}
          >
            <div className="min-w-0">
              <span className="sp-tone-chip grid size-11 place-items-center rounded-xl">
                <FeatureIcon name={feature.icon} className="size-5" />
              </span>
              <h3 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">{feature.title}</h3>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">{feature.description}</p>
              {feature.id === "health" ? (
                <Link
                  href="/health-check"
                  className="mt-5 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Try the free health check
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
            <div aria-hidden="true" key={feature.id} className="sp-fade-in min-w-0">
              <Visual />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
