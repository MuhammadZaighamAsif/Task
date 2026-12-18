"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ActionPreview, Column, RowChange } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { formatCell, isNumericType, pluralize } from "./format";
import { changeKind, confirmLabel, impactSentence, previewColumns } from "./preview-model";

export type ActionPreviewDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preview: ActionPreview | null;
  columns: Column[];
  onConfirm: () => Promise<void>;
  confirming: boolean;
};

/**
 * Shows exactly what an action will do (a before and after table) and asks the
 * person to confirm. Nothing is written until `onConfirm` is called.
 */
export function ActionPreviewDialog({ open, onOpenChange, preview, columns, onConfirm, confirming }: ActionPreviewDialogProps) {
  const shownColumns = preview ? previewColumns(preview, columns) : [];
  const destructive = preview?.plan.kind === "delete";

  return (
    <Dialog open={open} onOpenChange={(next) => (confirming ? undefined : onOpenChange(next))}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-4 overflow-hidden sm:max-w-3xl" showCloseButton={!confirming}>
        <DialogHeader>
          <DialogTitle>Review this change</DialogTitle>
          <DialogDescription>
            {preview ? (
              <>
                <span className="font-medium text-foreground">{preview.summary}</span>. Nothing changes until you confirm, and you can
                undo it afterwards.
              </>
            ) : (
              "Preparing a preview…"
            )}
          </DialogDescription>
        </DialogHeader>

        {preview ? (
          <>
            <p className="text-sm font-medium text-foreground" aria-live="polite">
              {impactSentence(preview)}
            </p>
            {preview.changes.length > 0 ? (
              <div className="max-h-[48dvh] overflow-auto rounded-lg border border-border">
                <table className="w-full min-w-max border-collapse text-sm">
                  <caption className="sr-only">Preview of the rows that will change</caption>
                  <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Change
                      </th>
                      {shownColumns.map((column) => (
                        <th
                          key={column.key}
                          scope="col"
                          className={cn("px-3 py-2 font-medium", isNumericType(column.type) && "text-right")}
                        >
                          {column.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {preview.changes.map((change, index) => (
                      <tr key={change.rowId ?? `new-${index}`}>
                        <td className="px-3 py-2 align-top">
                          <KindBadge change={change} />
                        </td>
                        {shownColumns.map((column) => (
                          <PreviewCell key={column.key} change={change} column={column} />
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {preview.truncated ? (
              <p className="text-xs text-muted-foreground">
                Showing the first {pluralize(preview.changes.length, "row")} of {preview.affected.toLocaleString("en-US")}. The rest
                will change the same way.
              </p>
            ) : null}
          </>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={confirming} className="h-11 sm:h-9">
            Cancel
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            onClick={() => void onConfirm()}
            disabled={confirming || !preview || preview.affected === 0}
            className="h-11 sm:h-9"
          >
            {confirming ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
            {preview ? confirmLabel(preview) : "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function KindBadge({ change }: { change: RowChange }) {
  const kind = changeKind(change);
  if (kind === "insert") return <Badge variant="secondary">New row</Badge>;
  if (kind === "delete") return <Badge variant="destructive">Deleted</Badge>;
  return <Badge variant="outline">Updated</Badge>;
}

function PreviewCell({ change, column }: { change: RowChange; column: Column }) {
  const kind = changeKind(change);
  const before = change.before?.[column.key] ?? null;
  const after = change.after?.[column.key] ?? null;
  const right = isNumericType(column.type) ? "text-right tabular-nums" : "";
  const text = (value: typeof before) => formatCell(value, column.type, column.currency);

  if (kind === "update" && before !== after) {
    return (
      <td className={cn("px-3 py-2 align-top", right)}>
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <del className="text-muted-foreground decoration-destructive/60">
            <span className="sr-only">Before: </span>
            {text(before) || "(empty)"}
          </del>
          <ArrowRight aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
          <ins className="font-medium text-foreground no-underline">
            <span className="sr-only">After: </span>
            {text(after) || "(empty)"}
          </ins>
        </span>
      </td>
    );
  }
  const value = kind === "delete" ? before : after;
  return (
    <td
      className={cn(
        "px-3 py-2 align-top",
        right,
        kind === "delete" ? "text-muted-foreground line-through decoration-destructive/60" : "text-foreground",
        kind === "update" && "text-muted-foreground",
      )}
    >
      {text(value)}
    </td>
  );
}
