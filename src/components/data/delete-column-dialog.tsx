"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Column } from "@/lib/data/types";

/** Asks before a column is taken out of a sheet. The values are kept, and Undo is offered straight after. */
export function DeleteColumnDialog({
  column,
  isLast,
  onOpenChange,
  onConfirm,
}: {
  column: Column | null;
  /** The only column left: it cannot be removed. */
  isLast: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (column: Column) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (!column) return;
    setBusy(true);
    try {
      await onConfirm(column);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={column !== null} onOpenChange={(open) => (busy ? undefined : onOpenChange(open))}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isLast ? "This is the last column" : "Delete this column?"}</DialogTitle>
          <DialogDescription>
            {column ? (
              isLast ? (
                <>A spreadsheet needs at least one column. Add another one first if you want to remove {column.label}.</>
              ) : (
                <>
                  The <span className="font-medium text-foreground">{column.label}</span> column will disappear from this sheet, its
                  exports and the assistant&apos;s answers. You can undo it right after.
                </>
              )
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy} className="h-11 sm:h-9">
            {isLast ? "Close" : "Keep it"}
          </Button>
          {isLast ? null : (
            <Button type="button" variant="destructive" onClick={() => void confirm()} disabled={busy} className="h-11 sm:h-9">
              {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
              Delete column
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
