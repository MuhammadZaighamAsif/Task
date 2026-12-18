import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { Plan } from "@/lib/plans";

/** The top of the overview: a greeting on a soft gradient, today's date, the plan and the main actions. */
export function OverviewHero({
  title,
  description,
  plan,
  now,
  actions,
}: {
  title: string;
  description: string;
  plan: Plan;
  now: Date;
  actions: ReactNode;
}) {
  const today = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(now);
  return (
    <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/15 via-card to-card p-5 ring-1 ring-foreground/10 sm:p-7">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:linear-gradient(to_left,black,transparent_70%)]"
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
            <span>{today}</span>
            <Badge variant={plan === "pro" ? "default" : "secondary"}>{plan === "pro" ? "Pro plan" : "Free plan"}</Badge>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground text-balance">{title}</h1>
          <p className="max-w-xl text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      </div>
    </header>
  );
}
