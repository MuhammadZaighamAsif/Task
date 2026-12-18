"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { isDismissedToday, NUDGE_STORAGE_KEY, nudgeMessage, shouldShowNudge, utcDay } from "./usage-nudge-model";

const DISMISS_EVENT = "usage-nudge:dismissed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(DISMISS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(DISMISS_EVENT, onChange);
  };
}

function readDismissedToday(): boolean {
  try {
    return isDismissedToday(window.localStorage.getItem(NUDGE_STORAGE_KEY));
  } catch {
    return false; // Storage blocked: show it, dismissal just won't stick.
  }
}

function dismiss() {
  try {
    window.localStorage.setItem(NUDGE_STORAGE_KEY, utcDay());
  } catch {
    /* ignore: the nudge simply comes back on the next visit */
  }
  window.dispatchEvent(new Event(DISMISS_EVENT));
}

/**
 * A quiet heads-up for Free users who have used 80% or more of today's AI
 * messages. Dismissible until the next UTC day; never rendered for Pro.
 * Rendered nothing on the server so a dismissal never flashes back in.
 */
export function UsageNudge({
  plan,
  used,
  max,
  className,
}: {
  plan: Plan;
  /** AI messages used today. */
  used: number;
  /** The plan's AI messages per day. */
  max: number;
  className?: string;
}) {
  const dismissedToday = useSyncExternalStore(subscribe, readDismissedToday, () => true);
  if (!shouldShowNudge({ plan, used, max, dismissedToday })) return null;

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 py-1 pr-1 pl-3 text-sm text-foreground",
        className,
      )}
    >
      <p className="min-w-0 py-1.5 text-pretty">
        {nudgeMessage(used, max)}{" "}
        <Link
          href="/pricing"
          className="rounded font-medium whitespace-nowrap text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          Upgrade
        </Link>
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss until tomorrow"
        className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 sm:size-8"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
