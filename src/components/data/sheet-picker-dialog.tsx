"use client";

import { useState } from "react";
import Link from "next/link";
import { FileSpreadsheet, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SheetSummary } from "@/lib/data/parse";
import { cn } from "@/lib/utils";
import { pluralize } from "./format";
import { defaultCandidates, defaultSelection, importableSheets, isPickOne, sheetBlock, toggleSheet, visibleSheets } from "./sheet-selection";

export type PendingWorkbook = {
  fileName: string;
  sheets: SheetSummary[];
  /** Spreadsheets the plan still has room for. */
  remaining: number;
  rowLimit: number;
};

const UPGRADE_LINK = "font-medium text-primary underline-offset-4 hover:underline";

/**
 * Shown before importing a workbook that has more than one sheet with data. Each
 * ticked sheet becomes its own spreadsheet; the plan's room is explained, never
 * silently clipped.
 */
export function SheetPickerDialog({
  pending,
  onConfirm,
  onCancel,
}: {
  pending: PendingWorkbook | null;
  onConfirm: (sheetNames: string[]) => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={pending !== null} onOpenChange={(open) => (open ? undefined : onCancel())}>
      <DialogContent
      // grid-cols minmax(0,…): without it the wide preview tables stretch the grid past the dialog's edge.
      className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl">
        {pending ? <PickerBody key={pending.fileName} pending={pending} onConfirm={onConfirm} onCancel={onCancel} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PickerBody({ pending, onConfirm, onCancel }: { pending: PendingWorkbook; onConfirm: (names: string[]) => void; onCancel: () => void }) {
  const { sheets, remaining, rowLimit } = pending;
  const shown = visibleSheets(sheets);
  const emptyNames = sheets.filter((s) => s.status === "empty").map((s) => s.name);
  const importable = importableSheets(sheets, rowLimit);
  // Hidden sheets are listed but start unticked, so "everything" means the ones in plain view.
  const candidates = defaultCandidates(sheets, rowLimit);
  const hiddenCount = shown.filter((s) => s.hidden).length;
  const [selected, setSelected] = useState(() => defaultSelection(sheets, rowLimit, remaining));
  // Free plan: room for one spreadsheet, so the tabs are radio choices ("pick the one you want") instead of ticks.
  const pickOne = isPickOne(remaining);
  const full = selected.length >= remaining;
  const clipped = candidates.length > remaining;
  const everything = defaultSelection(sheets, rowLimit, remaining);
  const allSelected = selected.length > 0 && selected.length === everything.length && everything.every((name) => selected.includes(name));

  return (
    <>
      <DialogHeader className="pr-8">
        <DialogTitle>{pickOne ? "Choose the sheet to import" : "Choose the sheets to import"}</DialogTitle>
        <DialogDescription>
          <span className="font-medium text-foreground">{pending.fileName}</span> has {shown.length} sheets with data
          {hiddenCount > 0 ? ` (${hiddenCount} hidden in the workbook${pickOne ? "" : ", so not ticked"})` : ""}.{" "}
          {pickOne
            ? "Your plan has room for one spreadsheet, so pick the sheet you want."
            : "The ones you pick open together as one workbook, with a tab for each sheet."}
        </DialogDescription>
      </DialogHeader>

      <div className="flex min-h-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {pickOne ? (selected.length === 0 ? "Pick one sheet" : `Importing "${selected[0]}"`) : `${pluralize(selected.length, "sheet")} selected`}
          </p>
          {pickOne ? null : (
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(allSelected ? [] : everything)} className="h-9 sm:h-7">
              {allSelected ? "Clear selection" : "Select all"}
            </Button>
          )}
        </div>

        {clipped ? (
          <p className="flex items-start gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm text-foreground">
            <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              Your plan has room for {pluralize(remaining, "more spreadsheet")}, so {remaining} of these {candidates.length} sheets can be imported now.{" "}
              {pickOne ? "Choose the one you want, or " : "Pick the ones you want, or "}
              <Link href="/pricing" className={UPGRADE_LINK}>
                upgrade to Pro to import them all as one workbook
              </Link>
              .
            </span>
          </p>
        ) : null}

        <ul className="-mx-1 flex min-h-0 flex-col gap-2 overflow-y-auto px-1 pb-1">
          {shown.map((sheet) => {
            const block = sheetBlock(sheet, rowLimit);
            const checked = selected.includes(sheet.name);
            const beyondPlan = !block && !checked && full && !pickOne;
            const disabled = block !== null || beyondPlan;
            const id = `sheet-${shown.indexOf(sheet)}`;
            return (
              <li key={sheet.name} className={cn("rounded-lg border border-border bg-card", checked && "border-primary/50 bg-primary/5", disabled && "opacity-80")}>
                <label htmlFor={id} className={cn("flex min-h-11 items-start gap-3 p-3", disabled ? "cursor-not-allowed" : "cursor-pointer")}>
                  <input
                    id={id}
                    type={pickOne ? "radio" : "checkbox"}
                    name={pickOne ? "sheet-to-import" : undefined}
                    checked={checked}
                    disabled={disabled}
                    onChange={() => setSelected((current) => toggleSheet(current, sheet.name, remaining))}
                    className="mt-0.5 size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-1.5 font-medium text-foreground">
                      <FileSpreadsheet aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{sheet.name}</span>
                      {sheet.hidden ? <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[0.7rem] font-normal text-muted-foreground">Hidden</span> : null}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {block === "unusable"
                        ? (sheet.note ?? "We couldn't read this sheet.")
                        : `${pluralize(sheet.rowCount, "row")} · ${pluralize(sheet.columnCount, "column")}`}
                    </span>
                    {block === "rows" ? (
                      <span className="text-xs text-muted-foreground">
                        Over the {rowLimit.toLocaleString("en-US")}-row limit on your plan.{" "}
                        <Link href="/pricing" className={UPGRADE_LINK}>
                          Upgrade for more spreadsheets
                        </Link>
                      </span>
                    ) : null}
                    {beyondPlan ? (
                      <span className="text-xs text-muted-foreground">
                        Not included: your plan has room for {pluralize(remaining, "more spreadsheet")}.{" "}
                        <Link href="/pricing" className={UPGRADE_LINK}>
                          Upgrade for more spreadsheets
                        </Link>
                      </span>
                    ) : null}
                  </span>
                </label>
                {sheet.preview.length > 0 && !block ? <Preview sheet={sheet} /> : null}
              </li>
            );
          })}
        </ul>

        {emptyNames.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Skipping {pluralize(emptyNames.length, "empty sheet")}: {emptyNames.join(", ")}.
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">Formulas are imported as their current values. Colours and other formatting aren&apos;t kept.</p>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} className="h-11 sm:h-9">
          Cancel
        </Button>
        <Button type="button" disabled={selected.length === 0} onClick={() => onConfirm(importable.filter((n) => selected.includes(n)))} className="h-11 sm:h-9">
          {selected.length > 1 ? `Import ${selected.length} sheets` : "Import sheet"}
        </Button>
      </DialogFooter>
    </>
  );
}

function Preview({ sheet }: { sheet: SheetSummary }) {
  return (
    <div className="relative mx-3 mb-3 overflow-x-auto rounded-md border border-border/70 bg-background" tabIndex={0} role="region" aria-label={`Preview of ${sheet.name}`}>
      <table className="w-full min-w-max border-collapse text-left text-xs">
        <thead>
          <tr className="bg-muted/60 text-muted-foreground">
            {sheet.headers.map((header, i) => (
              <th key={i} scope="col" className="max-w-40 truncate px-2 py-1 font-medium">
                {header || "(no name)"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.preview.map((row, r) => (
            <tr key={r} className="border-t border-border/60">
              {sheet.headers.map((_, c) => (
                <td key={c} className="max-w-40 truncate px-2 py-1 text-foreground">
                  {row[c] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
