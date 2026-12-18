import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { barPercent, describeSeries, seriesMax, seriesTotal, type DayUsage } from "./usage-series";

/** Seven-day usage bar chart built from plain elements (no chart library). */
export function UsageChart({ series }: { series: readonly DayUsage[] }) {
  const total = seriesTotal(series);
  const max = seriesMax(series);
  const { primaryAction } = siteConfig;

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Usage, last 7 days</CardTitle>
        <CardDescription>
          {total > 0 ? (
            <>
              <span className="tabular-nums">{total.toLocaleString("en-US")}</span> total across all metered actions
            </>
          ) : (
            "All metered actions, per day (UTC)"
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {total === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center">
            <span className="grid size-9 place-items-center rounded-full bg-muted text-muted-foreground">
              <BarChart3 aria-hidden="true" className="size-4" />
            </span>
            <p className="text-sm font-medium text-foreground">No usage yet</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              Your daily activity will be charted here as soon as you get started.
            </p>
            <Link href={primaryAction.href} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-1 h-11 sm:h-9")}>
              {primaryAction.label}
            </Link>
          </div>
        ) : (
          <figure className="flex flex-1 flex-col">
            <figcaption className="sr-only">{describeSeries(series)}</figcaption>
            {/* Fixed height (no flex-1: in a column flex container flex-basis 0 would collapse it). */}
            <ol className="relative grid h-48 shrink-0 grid-cols-7 gap-1.5 sm:gap-3" aria-label="Usage per day">
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-5 border-t border-dashed border-border" />
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[calc(50%+0.625rem)] border-t border-dashed border-border" />
              {series.map((day) => {
                const percent = barPercent(day.total, max);
                return (
                  <li key={day.date} className="relative flex min-w-0 flex-col items-center gap-2" title={`${day.label}: ${day.total}`}>
                    <span className="sr-only">
                      {day.label}: {day.total} {day.total === 1 ? "action" : "actions"}
                      {day.isToday ? " (today)" : ""}
                    </span>
                    <span aria-hidden="true" className="text-xs font-medium tabular-nums text-muted-foreground">
                      {day.total}
                    </span>
                    {/* Absolute bar: a % height on a flex child doesn't resolve, but it does against a positioned box. */}
                    <div aria-hidden="true" className="relative w-full flex-1">
                      <div
                        className={cn(
                          "absolute bottom-0 left-1/2 w-full max-w-9 -translate-x-1/2 rounded-t-md transition-[height]",
                          day.total === 0 ? "bg-muted" : day.isToday ? "bg-primary" : "bg-primary/35",
                        )}
                        style={{ height: day.total === 0 ? "2px" : `${Math.max(percent, 4)}%` }}
                      />
                    </div>
                    <span
                      aria-hidden="true"
                      className={cn("text-xs", day.isToday ? "font-semibold text-foreground" : "text-muted-foreground")}
                    >
                      {day.weekday}
                    </span>
                  </li>
                );
              })}
            </ol>
          </figure>
        )}
      </CardContent>
    </Card>
  );
}
