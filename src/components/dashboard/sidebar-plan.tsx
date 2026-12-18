"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CreditCard, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { SidebarLink } from "./sidebar-link";
import { usageMeter } from "./sidebar-model";

type Usage = { used: number; max: number };

/**
 * Other parts of the app can dispatch this (detail: `{ used, max }`) after an
 * AI message so the meter updates without waiting for a page refresh.
 */
export const USAGE_CHANGED_EVENT = "usage:changed";

function isUsage(value: unknown): value is Usage {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Usage).used === "number" &&
    typeof (value as Usage).max === "number"
  );
}

const BAR_COLOR = { ok: "bg-primary", warn: "bg-amber-500", full: "bg-destructive" } as const;

/**
 * Plan badge, today's AI-message meter and the money action: "Upgrade to Pro"
 * on Free, "Manage billing" on Pro. Collapses to a single icon link.
 * The parent keys this by the usage numbers so a fresh layout value replaces local updates.
 */
export function SidebarPlan({ plan, usage, collapsible = false }: { plan: Plan; usage: Usage; collapsible?: boolean }) {
  const [live, setLive] = useState(usage);

  useEffect(() => {
    function onChange(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (isUsage(detail)) setLive(detail);
    }
    window.addEventListener(USAGE_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(USAGE_CHANGED_EVENT, onChange);
  }, []);

  const isPro = plan === "pro";
  const meter = usageMeter(live.used, live.max);
  const shownUsed = Math.min(live.used, live.max);

  return (
    <>
      <div
        className={cn(
          "rounded-lg border border-sidebar-border bg-card p-2.5 shadow-xs",
          collapsible && "lg:in-data-[sidebar=collapsed]:hidden",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-foreground">AI messages today</p>
          <Badge variant={isPro ? "default" : "secondary"}>{isPro ? "Pro" : "Free"}</Badge>
        </div>
        <div
          role="progressbar"
          aria-label="AI messages used today"
          aria-valuemin={0}
          aria-valuemax={live.max}
          aria-valuenow={shownUsed}
          aria-valuetext={`${shownUsed} of ${live.max} used`}
          className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className={cn("h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none", BAR_COLOR[meter.level])}
            style={{ width: `${meter.percent}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
          {meter.level === "full" ? "Daily limit reached" : `${shownUsed} of ${live.max} used · ${meter.remaining} left`}
        </p>
        {isPro ? (
          <Link href="/dashboard/billing" className={cn(buttonVariants({ variant: "outline" }), "mt-2.5 h-11 w-full lg:h-7")}>
            <CreditCard aria-hidden="true" />
            Manage billing
          </Link>
        ) : (
          <Link href="/pricing" className={cn(buttonVariants(), "mt-2.5 h-11 w-full lg:h-7")}>
            <Sparkles aria-hidden="true" />
            Upgrade to Pro
          </Link>
        )}
      </div>

      {collapsible ? (
        <div className="hidden lg:in-data-[sidebar=collapsed]:block">
          {isPro ? (
            <SidebarLink href="/dashboard/billing" label="Pro plan: manage billing" icon="Sparkles" collapsible />
          ) : (
            <SidebarLink href="/pricing" label="Upgrade to Pro" icon="Rocket" collapsible />
          )}
        </div>
      ) : null}
    </>
  );
}
