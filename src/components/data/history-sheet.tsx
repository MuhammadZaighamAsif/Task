"use client";

import { useEffect, useRef, useState } from "react";
import { History, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { ChangeActor, ChangeRecord } from "@/lib/data/types";
import type { LimitReachedBody, Plan } from "@/lib/plans";
import { ApiError, errorMessage, fetchChanges, undoChange } from "./api";
import { notifyDatasetChanged } from "./events";
import { formatDateTime, pluralize, relativeTime } from "./format";

export const FREE_HISTORY_LIMIT = 10;

export function actorLabel(actor: ChangeActor): string {
  return actor === "user" ? "You" : actor === "assistant" ? "Assistant" : "System";
}

/** Why a change cannot be undone, or null when it can. */
export function undoBlockedReason(change: ChangeRecord): string | null {
  if (change.undoneAt) return "Already undone";
  if (change.kind === "undo") return "Undo steps can't be undone";
  if (change.kind === "import") return "The original import can't be undone";
  return null;
}

export function HistorySheet({
  open,
  onOpenChange,
  datasetId,
  plan,
  refreshToken,
  onUpgrade,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId: string;
  plan: Plan;
  /** Changes whenever the data changed, so the list refetches. */
  refreshToken: number;
  onUpgrade: (reason: LimitReachedBody["limit"]) => void;
}) {
  const [loaded, setLoaded] = useState<{ token: number; changes: ChangeRecord[]; error: string | null } | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);
  /** The refresh token the list on screen was loaded for (null until the first success). */
  const loadedToken = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    // Reopening with nothing changed since the last load: show what we already have.
    if (loadedToken.current === refreshToken) return;
    const controller = new AbortController();
    fetchChanges(datasetId, controller.signal)
      .then((changes) => {
        loadedToken.current = refreshToken;
        setLoaded({ token: refreshToken, changes, error: null });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded({ token: refreshToken, changes: [], error: errorMessage(failure) });
      });
    return () => controller.abort();
  }, [open, datasetId, refreshToken]);

  const loading = loaded === null || loaded.token !== refreshToken;

  async function undo(change: ChangeRecord) {
    setUndoing(change.id);
    try {
      await undoChange(datasetId, change.id);
      toast.success("Change undone");
      notifyDatasetChanged(datasetId);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 402 && failure.limit) onUpgrade(failure.limit);
      else toast.error(errorMessage(failure));
    } finally {
      setUndoing(null);
    }
  }

  const changes = loaded?.changes ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle>Change history</SheetTitle>
          <SheetDescription>Every change to this spreadsheet is recorded. Undo any of them with one click.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">
          {loading && !loaded ? (
            <div className="space-y-3" role="status" aria-busy="true">
              <span className="sr-only">Loading history</span>
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : loaded?.error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {loaded.error}
            </p>
          ) : changes.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center">
              <span className="grid size-9 place-items-center rounded-full bg-muted text-muted-foreground">
                <History aria-hidden="true" className="size-4" />
              </span>
              <p className="text-sm font-medium text-foreground">No changes yet</p>
              <p className="max-w-xs text-sm text-muted-foreground">Edits you or the assistant make will show up here, with an Undo button.</p>
            </div>
          ) : (
            <ol className="flex flex-col gap-2" aria-busy={loading || undefined}>
              {changes.map((change) => {
                const blocked = undoBlockedReason(change);
                return (
                  <li key={change.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className={change.undoneAt ? "text-sm text-muted-foreground line-through" : "text-sm font-medium text-foreground"}>
                          {change.summary}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <Badge variant={change.actor === "assistant" ? "default" : "secondary"}>{actorLabel(change.actor)}</Badge>
                          <span>{pluralize(change.affected, "row")}</span>
                          <time dateTime={change.createdAt} title={formatDateTime(change.createdAt)}>
                            {relativeTime(change.createdAt)}
                          </time>
                          {change.undoneAt ? <span>· undone</span> : null}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={blocked !== null || undoing !== null}
                        title={blocked ?? undefined}
                        aria-label={`Undo: ${change.summary}`}
                        onClick={() => void undo(change)}
                        className="h-11 shrink-0 gap-1.5 sm:h-8"
                      >
                        {undoing === change.id ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Undo2 aria-hidden="true" />}
                        Undo
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {plan === "free" && changes.length >= FREE_HISTORY_LIMIT ? (
            <div className="mt-4 flex flex-col gap-2 rounded-lg bg-primary/5 p-3 text-sm ring-1 ring-primary/20">
              <p className="text-foreground">
                You&apos;re seeing your last {FREE_HISTORY_LIMIT} changes. Pro keeps your full history, so you can undo older changes too.
              </p>
              <Button size="sm" variant="outline" className="h-11 self-start sm:h-8" onClick={() => onUpgrade("pro_feature")}>
                See Pro
              </Button>
            </div>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
