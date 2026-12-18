"use client";

import Link from "next/link";
import { CircleAlert } from "lucide-react";
import type { Plan } from "@/lib/plans";
import { resetsInText } from "./reset-countdown";
import { useMinuteClock } from "./use-minute-clock";

/**
 * One line under a usage meter. Normal state: when it resets. At the limit: an
 * icon plus words (never colour alone) with the next step. The live countdown
 * appears after the page loads; until then the text says "midnight UTC".
 */
export function LimitNote({ atLimit, plan }: { atLimit: boolean; plan: Plan }) {
  const now = useMinuteClock();
  const resets = now ? resetsInText(now) : "Resets at midnight UTC";

  if (!atLimit) {
    return <p className="text-xs text-muted-foreground">{now ? `${resets} (midnight UTC)` : resets}</p>;
  }

  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-foreground">
      <CircleAlert aria-hidden="true" className="size-3.5 shrink-0 text-destructive" />
      <span className="font-medium">Limit reached.</span>
      <span className="text-muted-foreground">{resets}</span>
      {plan === "free" ? (
        <>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <Link
            href="/pricing"
            className="inline-flex min-h-11 items-center rounded font-medium sm:min-h-6 text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            Upgrade for more
          </Link>
        </>
      ) : null}
    </p>
  );
}
