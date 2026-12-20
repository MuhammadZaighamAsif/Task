"use client";

import { Check, Layers, Loader2, Pencil, Plus, Trash2, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TabChange } from "@/lib/data/workbook";
import { cn } from "@/lib/utils";
import type { PreviewState } from "./storage";

const ICON: Record<TabChange["op"], LucideIcon> = { add: Plus, rename: Pencil, remove: Trash2 };

function title(change: TabChange): string {
  switch (change.op) {
    case "add":
      return `Add the tab "${change.name}"`;
    case "rename":
      return `Rename the tab "${change.from}" to "${change.name}"`;
    case "remove":
      return `Delete the tab "${change.label}"`;
  }
}

function detail(change: TabChange): string {
  switch (change.op) {
    case "add":
      return change.columns ? `Columns: ${change.columns.map((c) => c.label).join(", ")}` : "A new empty tab with the columns Name and Notes. You can change them afterwards";
    case "rename":
      return "Only the tab's name changes. Its data stays as it is";
    case "remove":
      return `${change.rowCount.toLocaleString("en-US")} ${change.rowCount === 1 ? "row" : "rows"} will be deleted for good. The other tabs stay`;
  }
}

/** The confirm/cancel card for a change to the workbook's tabs that the assistant proposed. */
export function TabChangeCard({
  change,
  state,
  error,
  onConfirm,
  onCancel,
}: {
  change: TabChange;
  state: PreviewState;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const Icon = ICON[change.op] ?? Layers;
  const destructive = change.op === "remove";
  return (
    <section aria-label="Proposed tab change" className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-border bg-background p-3">
      <div className="flex items-start gap-2.5">
        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", destructive ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary")}>
          <Icon className="size-3.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium break-words text-foreground">{title(change)}</p>
          <p className="text-xs text-muted-foreground">{detail(change)}</p>
        </div>
      </div>

      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}

      {state === "pending" || state === "applying" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant={destructive ? "destructive" : "default"} className="h-11 flex-1 px-4 text-sm lg:h-9" disabled={state === "applying"} onClick={onConfirm}>
            {state === "applying" ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {state === "applying" ? "Working…" : destructive ? "Confirm delete" : "Confirm"}
          </Button>
          <Button type="button" variant="outline" className="h-11 flex-1 px-4 text-sm lg:h-9" disabled={state === "applying"} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground" role="status">
          {state === "applied" ? <Check className="size-3.5" aria-hidden /> : null}
          {state === "applied" ? "Done" : state === "cancelled" ? "Cancelled. Nothing was changed." : "Out of date because the sheet changed. Ask again."}
        </p>
      )}
    </section>
  );
}
