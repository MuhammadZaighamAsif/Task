"use client";

import { Check, Columns3, Loader2, Pencil, Plus, Trash2, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isSchemaPlan, type ActionPreview, type Column } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { buildDiffTable, type DiffCell, type DiffTable } from "./diff";
import { rowsLabel } from "./format";
import type { PreviewState } from "./storage";

const KIND_ICON: Record<ActionPreview["plan"]["kind"], LucideIcon> = {
  update: Pencil,
  insert: Plus,
  delete: Trash2,
  add_column: Columns3,
  delete_column: Columns3,
  rename_column: Columns3,
};

function headline(preview: ActionPreview): string {
  const rows = rowsLabel(preview.affected);
  switch (preview.plan.kind) {
    case "insert":
      return `${rows} will be added`;
    case "delete":
      return `${rows} will be deleted`;
    case "update":
      return `${rows} will change`;
    case "add_column":
      return "A new empty column will be added";
    case "delete_column":
      return "The column is hidden and its values are kept, so Undo brings it back";
    case "rename_column":
      return "Only the column name changes. Your values stay where they are";
  }
}

function Cell({ cell, kind }: { cell: DiffCell; kind: DiffTable["kind"] }) {
  if (kind === "update" && cell.changed) {
    return (
      <>
        <span className="sr-only">Changed from </span>
        <span className="text-muted-foreground line-through decoration-muted-foreground/60">{cell.before}</span>
        <span className="sr-only"> to </span>
        <span aria-hidden className="px-1 text-muted-foreground">
          →
        </span>
        <span className="rounded bg-primary/10 px-1 font-medium text-foreground">{cell.after}</span>
      </>
    );
  }
  if (kind === "insert") {
    return <span className="rounded bg-primary/10 px-1 font-medium text-foreground">{cell.after}</span>;
  }
  if (kind === "delete") {
    return <span className="text-muted-foreground line-through decoration-muted-foreground/60">{cell.before}</span>;
  }
  return <span>{cell.after}</span>;
}

function DiffView({ preview, columns }: { preview: ActionPreview; columns: readonly Column[] }) {
  const table = buildDiffTable(preview, columns);
  if (table.rows.length === 0) return null;
  const tag = table.kind === "insert" ? "New" : table.kind === "delete" ? "Removed" : null;

  return (
    <div
      className="max-h-56 overflow-auto overscroll-contain rounded-md border border-border"
      tabIndex={0}
      role="region"
      aria-label="Rows affected by this change"
    >
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">{preview.summary}</caption>
        <thead className="sticky top-0 bg-muted text-muted-foreground">
          <tr>
            {tag ? (
              <th scope="col" className="px-2 py-1.5 font-medium">
                <span className="sr-only">Change</span>
              </th>
            ) : null}
            {table.columns.map((column) => (
              <th key={column.key} scope="col" className="px-2 py-1.5 font-medium whitespace-nowrap">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id} className="border-t border-border align-top">
              {tag ? (
                <td className="px-2 py-1.5 font-medium whitespace-nowrap text-muted-foreground">{tag}</td>
              ) : null}
              {row.cells.map((cell, i) => (
                <td key={table.columns[i].key} className="max-w-[14rem] px-2 py-1.5 break-words">
                  <Cell cell={cell} kind={table.kind} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A proposed change, shown exactly as the engine computed it. Nothing is
 * applied until the user presses Confirm.
 */
export function PreviewCard({
  preview,
  state,
  columns,
  error,
  onConfirm,
  onCancel,
}: {
  preview: ActionPreview;
  state: PreviewState;
  columns: readonly Column[];
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const Icon = KIND_ICON[preview.plan.kind];
  const isSchema = isSchemaPlan(preview.plan);
  const isDelete = preview.plan.kind === "delete" || preview.plan.kind === "delete_column";
  const actionable = isSchema || preview.affected > 0;
  const shown = preview.changes.length;

  return (
    <section aria-label="Proposed change" className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-border bg-background p-3">
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-md",
            isDelete ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary",
          )}
        >
          <Icon className="size-3.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium break-words text-foreground">{preview.summary}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{actionable ? headline(preview) : "No rows match"}</p>
        </div>
      </div>

      {actionable && !isSchema ? <DiffView preview={preview} columns={columns} /> : null}

      {!isSchema && (preview.truncated || shown < preview.affected) ? (
        <p className="text-xs text-muted-foreground">
          Showing the first {shown} of {rowsLabel(preview.affected)}. All of them will be changed if you confirm.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}

      {state === "pending" || state === "applying" ? (
        actionable ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={isDelete ? "destructive" : "default"}
              className="h-11 flex-1 px-4 text-sm lg:h-9"
              disabled={state === "applying"}
              onClick={onConfirm}
            >
              {state === "applying" ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {state === "applying" ? "Applying…" : isDelete ? "Confirm delete" : "Confirm"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 px-4 text-sm lg:h-9"
              disabled={state === "applying"}
              onClick={onCancel}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Nothing to confirm.</p>
        )
      ) : (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground" role="status">
          {state === "applied" ? <Check className="size-3.5" aria-hidden /> : null}
          {state === "applied"
            ? "Applied"
            : state === "cancelled"
              ? "Cancelled. Nothing was changed."
              : "Out of date because the table changed. Ask again to get a fresh preview."}
        </p>
      )}
    </section>
  );
}
