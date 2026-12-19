import type { ActionPreview, CellValue, Column, RowData } from "@/lib/data/types";
import { formatCell } from "./format";

/** The preview's changes laid out as a compact table. Pure, so the layout rules are testable. */

export type DiffCell = {
  /** Shown text before the change (null when there was no row yet). */
  before: string | null;
  /** Shown text after the change (null when the row goes away). */
  after: string | null;
  changed: boolean;
};

export type DiffRow = { id: string; cells: DiffCell[] };

export type DiffTable = {
  kind: "update" | "insert" | "delete";
  columns: Column[];
  rows: DiffRow[];
};

const MAX_COLUMNS = 6;
const DELETE_COLUMNS = 4;

function same(a: CellValue | undefined, b: CellValue | undefined): boolean {
  return Object.is(a ?? null, b ?? null);
}

function show(data: RowData | null, column: Column): string | null {
  return data === null ? null : formatCell(data[column.key], column.type, column.currency);
}

export function buildDiffTable(preview: ActionPreview, columns: readonly Column[]): DiffTable {
  const changes = preview.changes;

  if (preview.plan.kind === "insert") {
    const used = columns.filter((c) => changes.some((ch) => ch.after && ch.after[c.key] !== null && ch.after[c.key] !== undefined && ch.after[c.key] !== ""));
    const shown = (used.length > 0 ? used : columns).slice(0, MAX_COLUMNS);
    return {
      kind: "insert",
      columns: shown,
      rows: changes.map((ch, i) => ({
        id: ch.rowId ?? `new-${i}`,
        cells: shown.map((c) => ({ before: null, after: show(ch.after, c), changed: true })),
      })),
    };
  }

  if (preview.plan.kind === "delete") {
    const shown = columns.slice(0, DELETE_COLUMNS);
    return {
      kind: "delete",
      columns: shown,
      rows: changes.map((ch, i) => ({
        id: ch.rowId ?? `del-${i}`,
        cells: shown.map((c) => ({ before: show(ch.before, c), after: null, changed: true })),
      })),
    };
  }

  const changedColumns = columns.filter((c) =>
    changes.some((ch) => !same(ch.before?.[c.key], ch.after?.[c.key])),
  );
  const identity = columns.find((c) => !changedColumns.includes(c));
  const shown = [...(identity ? [identity] : []), ...changedColumns].slice(0, MAX_COLUMNS);
  return {
    kind: "update",
    columns: shown,
    rows: changes.map((ch, i) => ({
      id: ch.rowId ?? `row-${i}`,
      cells: shown.map((c) => {
        const changed = !same(ch.before?.[c.key], ch.after?.[c.key]);
        return { before: show(ch.before, c), after: show(ch.after, c), changed };
      }),
    })),
  };
}

export function applyVerb(kind: ActionPreview["plan"]["kind"]): "updated" | "added" | "deleted" {
  return kind === "insert" || kind === "add_column" ? "added" : kind === "delete" || kind === "delete_column" ? "deleted" : "updated";
}
