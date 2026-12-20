"use client";

import Link from "next/link";
import { FilePlus2, Sparkles, Upload } from "lucide-react";
import { openCopilot } from "@/components/data/events";

const CARD =
  "group flex w-full items-start gap-3 rounded-xl bg-card p-4 text-left ring-1 ring-foreground/10 outline-none transition-[box-shadow,transform] duration-200 motion-reduce:transition-none motion-safe:hover:-translate-y-px hover:shadow-card focus-visible:ring-2 focus-visible:ring-ring";
const ICON = "grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary";

/** Three ways to start, always one click away from the overview. */
export function QuickActions() {
  return (
    <section aria-label="Quick start" className="grid gap-3 sm:grid-cols-3">
      <Link href="/dashboard/data" className={CARD}>
        <span className={ICON}>
          <Upload aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="block text-sm font-medium text-foreground">Upload a spreadsheet</span>
          <span className="block text-sm text-muted-foreground">Excel, CSV or a Google Sheets link.</span>
        </span>
      </Link>
      <Link href="/dashboard/data?new=blank" className={CARD}>
        <span className={ICON}>
          <FilePlus2 aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="block text-sm font-medium text-foreground">Start a blank sheet</span>
          <span className="block text-sm text-muted-foreground">Choose your own columns and type straight in.</span>
        </span>
      </Link>
      <button type="button" onClick={() => openCopilot()} className={CARD}>
        <span className={ICON}>
          <Sparkles aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="block text-sm font-medium text-foreground">Ask the assistant</span>
          <span className="block text-sm text-muted-foreground">Questions about your data, in plain English.</span>
        </span>
      </button>
    </section>
  );
}
