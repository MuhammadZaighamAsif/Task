"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LIMIT_REACHED } from "@/lib/plans";
import { ApiError, errorMessage, undoChange } from "./api";
import { notifyDatasetChanged } from "./events";
import { fixAllLabel, readApplyManyBody, totalRows, type FixAllOutcome, type FixAllSet } from "./fix-all-model";
import { pluralize } from "./format";

const GENERIC = "Something went wrong. Please try again.";

/** POST the fixes. A 422 still carries what was applied before the run stopped. */
async function applyMany(datasetId: string, set: FixAllSet): Promise<FixAllOutcome> {
  let res: Response;
  try {
    res = await fetch(`/api/datasets/${encodeURIComponent(datasetId)}/actions/apply-many`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plans: set.items.map((item) => item.plan) }),
    });
  } catch {
    throw new ApiError("We couldn't reach the server. Check your connection and try again.", 0);
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.status === 402 && (body as { error?: unknown } | null)?.error === LIMIT_REACHED) {
    throw new ApiError("You've reached your plan limit.", 402, (body as { limit: "pro_feature" }).limit);
  }
  const outcome = res.ok || res.status === 422 ? readApplyManyBody(set.items, body) : null;
  if (outcome) return outcome;
  const message = typeof (body as { message?: unknown } | null)?.message === "string" ? (body as { message: string }).message : GENERIC;
  throw new ApiError(message, res.status);
}

/**
 * The one combined confirmation for "Fix all" (Pro). Lists every fix with how many rows it touches;
 * nothing is applied until Confirm, and each fix is its own entry in History.
 */
export function FixAllDialog({
  open,
  onOpenChange,
  datasetId,
  set,
  onUpgrade,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId: string;
  set: FixAllSet;
  /** The server said this is a Pro feature (the plan changed since the page loaded). */
  onUpgrade: () => void;
  /** Issues handled by the run, so the sheet can mark them fixed. */
  onApplied: (issueIds: string[]) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const destructive = set.items.some((item) => item.removes);

  async function undoAll(changeIds: string[]) {
    try {
      // Newest first, so each undo sees the data as that fix left it.
      for (const changeId of [...changeIds].reverse()) await undoChange(datasetId, changeId);
      toast.success("All fixes undone");
    } catch (failure) {
      toast.error(errorMessage(failure));
    } finally {
      notifyDatasetChanged(datasetId);
    }
  }

  async function confirm() {
    setConfirming(true);
    setError(null);
    try {
      const outcome = await applyMany(datasetId, set);
      onApplied(outcome.issueIds);
      onOpenChange(false);
      const action = outcome.changeIds.length > 0 ? { label: "Undo all", onClick: () => void undoAll(outcome.changeIds) } : undefined;
      if (outcome.stopped) toast.error(outcome.summary, { action, duration: 15_000 });
      else toast.success(outcome.summary, { action, duration: 12_000 });
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 402 && failure.limit === "pro_feature") {
        onOpenChange(false);
        onUpgrade();
      } else {
        setError(errorMessage(failure));
      }
    } finally {
      setConfirming(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (confirming ? undefined : onOpenChange(next))}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-4 overflow-hidden sm:max-w-xl" showCloseButton={!confirming}>
        <DialogHeader>
          <DialogTitle>Review {pluralize(set.items.length, "fix", "fixes")}</DialogTitle>
          <DialogDescription>
            Nothing changes until you confirm. Each fix is saved as its own change in History, so you can undo any of them (or all at once
            right after).
          </DialogDescription>
        </DialogHeader>

        <ol className="max-h-[50dvh] divide-y divide-border overflow-y-auto rounded-lg border border-border" aria-label="Fixes to apply">
          {set.items.map((item) => (
            <li key={item.issueId} className="flex items-start justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-foreground">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.message}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm text-foreground tabular-nums">{pluralize(item.rows, "row")}</span>
                {item.removes ? <Badge variant="destructive">Removes rows</Badge> : null}
              </div>
            </li>
          ))}
        </ol>

        <p className="text-sm text-muted-foreground" aria-live="polite">
          {pluralize(set.items.length, "fix", "fixes")} touching up to {pluralize(totalRows(set.items), "row")} in total.
          {set.truncated
            ? ` ${pluralize(set.available - set.items.length, "more issue")} will remain; run the check again after this to get to them.`
            : ""}
        </p>

        {error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={confirming} className="h-11 sm:h-9">
            Cancel
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            onClick={() => void confirm()}
            disabled={confirming || set.items.length === 0}
            className="h-11 sm:h-9"
          >
            {confirming ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
            {confirming ? "Applying…" : fixAllLabel(set)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
