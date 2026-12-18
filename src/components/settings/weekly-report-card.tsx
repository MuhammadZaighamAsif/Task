"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { setWeeklyReport } from "@/app/dashboard/settings/actions";
import { cn } from "@/lib/utils";

/** Opt in to the Monday data health email. Pro only; Free sees what it is and how to get it. */
export function WeeklyReportCard({ isPro, initialEnabled }: { isPro: boolean; initialEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !enabled;
    setEnabled(next); // Optimistic; rolled back if the save fails.
    startTransition(async () => {
      const result = await setWeeklyReport(next);
      if (!result.ok) {
        setEnabled(!next);
        toast.error(result.error);
        return;
      }
      toast.success(result.enabled ? "Weekly report turned on" : "Weekly report turned off");
    });
  }

  return (
    <Card id="weekly-report">
      <CardHeader>
        <CardTitle>Weekly data health report</CardTitle>
        <CardDescription>
          Every Monday we check your newest spreadsheets and email you the health score and the top issues. Nothing is changed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isPro ? (
          <div className="flex items-center justify-between gap-4">
            <span id="weekly-report-label" className="text-sm font-medium text-foreground">
              Email me the weekly report
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-labelledby="weekly-report-label"
              onClick={toggle}
              disabled={pending}
              className={cn(
                "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-transparent transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60",
                "before:absolute before:-inset-2 before:content-['']", // 44px touch target
                enabled ? "bg-primary" : "bg-input",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "block size-5 rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none",
                  enabled ? "translate-x-6" : "translate-x-1",
                )}
              />
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">The weekly report is included with Pro.</p>
            <Link href="/pricing" className={cn(buttonVariants({ variant: "outline" }), "h-9 w-fit")}>
              See Pro
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
