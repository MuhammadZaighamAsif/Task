import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Info, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** One headline figure. `hint` is the small line under it. */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "good" | "bad";
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          {Icon ? (
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon aria-hidden="true" className="size-4" />
            </span>
          ) : null}
        </div>
        <p
          className={cn(
            "text-2xl font-semibold tracking-tight tabular-nums",
            tone === "bad" ? "text-destructive" : tone === "good" ? "text-emerald-600 dark:text-emerald-400" : "text-foreground",
          )}
        >
          {value}
        </p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

/** A titled block of the page. */
export function Panel({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** A heads-up: setup missing, data cut short, or a source that failed. */
export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn"; title: string; children?: ReactNode }) {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <div
      role={tone === "warn" ? "alert" : "status"}
      className={cn(
        "flex gap-3 rounded-xl border p-4 text-sm",
        tone === "warn" ? "border-amber-500/40 bg-amber-500/10" : "border-border bg-muted/50",
      )}
    >
      <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", tone === "warn" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")} />
      <div className="min-w-0 space-y-1">
        <p className="font-medium text-foreground">{title}</p>
        {children ? <div className="text-muted-foreground">{children}</div> : null}
      </div>
    </div>
  );
}

const PILL_TONES = {
  good: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  bad: "bg-destructive/10 text-destructive",
  warn: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  info: "bg-primary/10 text-primary",
  muted: "bg-muted text-muted-foreground",
} as const;

export function Pill({ tone = "muted", children }: { tone?: keyof typeof PILL_TONES; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", PILL_TONES[tone])}>{children}</span>
  );
}

export function PlanPill({ plan }: { plan: "free" | "pro" }) {
  return <Pill tone={plan === "pro" ? "info" : "muted"}>{plan === "pro" ? "Pro" : "Free"}</Pill>;
}

/** Stripe subscription and charge statuses in plain words. */
export function StatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; tone: keyof typeof PILL_TONES }> = {
    active: { label: "Active", tone: "good" },
    trialing: { label: "Trial", tone: "info" },
    past_due: { label: "Past due", tone: "bad" },
    unpaid: { label: "Unpaid", tone: "bad" },
    canceled: { label: "Canceled", tone: "muted" },
    incomplete: { label: "Incomplete", tone: "warn" },
    incomplete_expired: { label: "Expired", tone: "muted" },
    paused: { label: "Paused", tone: "muted" },
    succeeded: { label: "Paid", tone: "good" },
    failed: { label: "Failed", tone: "bad" },
    pending: { label: "Pending", tone: "warn" },
    refunded: { label: "Refunded", tone: "warn" },
  };
  const entry = map[status] ?? { label: status, tone: "muted" as const };
  return <Pill tone={entry.tone}>{entry.label}</Pill>;
}

/** Wide tables scroll sideways on a phone instead of squashing. */
export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-lg border border-border outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
      {children}
    </div>
  );
}

export const TH = "px-3 py-2 text-left text-xs font-medium whitespace-nowrap text-muted-foreground";
export const TD = "px-3 py-2.5 align-middle text-sm";

/** Daily bars built from plain elements, with a text summary for screen readers. */
export function SeriesBars({
  points,
  label,
  unit,
}: {
  points: readonly { date: string; value: number }[];
  label: string;
  unit: string;
}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const last = points.length - 1;
  return (
    <figure>
      <figcaption className="sr-only">
        {label}: {total} {unit} over {points.length} days.
      </figcaption>
      <div aria-hidden="true" className="flex h-36 items-end gap-[3px]">
        {points.map((p, i) => (
          <div key={p.date} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${p.date}: ${p.value} ${unit}`}>
            <div
              className={cn("w-full rounded-t-sm", p.value === 0 ? "bg-muted" : i === last ? "bg-primary" : "bg-primary/40 group-hover:bg-primary/70")}
              style={{ height: p.value === 0 ? "2px" : `${Math.max(4, (p.value / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-xs text-muted-foreground">
        <span>{points[0]?.date.slice(5)}</span>
        <span className="tabular-nums">
          {total} {unit}
        </span>
        <span>{points[last]?.date.slice(5)}</span>
      </div>
    </figure>
  );
}

export function Pager({ page, pages, total, href }: { page: number; pages: number; total: number; href: (page: number) => string }) {
  if (pages <= 1) return <p className="text-xs text-muted-foreground">{total} in total</p>;
  const link = "inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60";
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground tabular-nums">
        Page {page} of {pages} · {total} in total
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={link} rel="prev">
            <ChevronLeft aria-hidden="true" className="size-4" />
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={href(page + 1)} className={link} rel="next">
            Next
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
