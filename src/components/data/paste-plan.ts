import { detectDateOrder, parseValue } from "@/lib/data/detect";
import type { CellValue, Column, DataRow, RowData } from "@/lib/data/types";
import { isSingleCell, type CellRange } from "./cell-range";

/** Most rows one paste may add below the table (the server allows 200 per insert). */
export const PASTE_MAX_NEW_ROWS = 200;

/** The text of the cells in a range, ready for the clipboard. Rows past the end of the table are left out. */
export function rangeToGrid(range: CellRange, rows: readonly DataRow[], columns: readonly Column[]): string[][] {
  const grid: string[][] = [];
  for (let r = range.r1; r <= Math.min(range.r2, rows.length - 1); r += 1) {
    const line: string[] = [];
    for (let c = range.c1; c <= Math.min(range.c2, columns.length - 1); c += 1) {
      const value = rows[r].data[columns[c].key];
      line.push(value === null || value === undefined ? "" : typeof value === "boolean" ? (value ? "TRUE" : "FALSE") : String(value));
    }
    grid.push(line);
  }
  return grid;
}

export type PasteEdit = { rowIndex: number; column: Column; value: CellValue };

export type PastePlan = {
  /** Changes to rows that exist. */
  edits: PasteEdit[];
  /** Rows to add below the last one. */
  newRows: RowData[];
  /** Pasted values that did not fit the column they landed in (left as they were). */
  skipped: number;
  /** Part of the paste fell outside the columns, or below the table where rows cannot be added. */
  clipped: boolean;
  /** Cells that will change or be filled. */
  cells: number;
};

/**
 * Work out what pasting `grid` does. It lands with its top-left corner on the top-left of the selection.
 * One copied cell pasted onto a larger selection fills the whole selection (like Google Sheets). Values are
 * converted to the column type; the ones that don't fit are skipped, never guessed. Pasting below the last
 * row adds rows when `canAddRows` is true, otherwise that part is left out.
 */
export function planPaste(input: {
  grid: readonly (readonly string[])[];
  selection: CellRange;
  rows: readonly DataRow[];
  columns: readonly Column[];
  canAddRows: boolean;
}): PastePlan {
  const { grid, selection, rows, columns, canAddRows } = input;
  const plan: PastePlan = { edits: [], newRows: [], skipped: 0, clipped: false, cells: 0 };
  if (grid.length === 0 || columns.length === 0) return plan;

  const width = Math.max(...grid.map((line) => line.length));
  // A "20/03/2026" in a date column is read with the order the whole pasted column uses.
  const dateOrders = new Map<number, "dmy" | "mdy">();
  columns.forEach((column, index) => {
    if (column.type !== "date") return;
    const from = selection.c1;
    const j = grid.length === 1 && width === 1 ? 0 : index - from;
    if (j < 0 || j >= width) return;
    dateOrders.set(index, detectDateOrder(grid.map((line) => line[j] ?? "").filter((v) => v.trim() !== "")));
  });

  const convert = (text: string, column: Column, colIndex: number): { ok: true; value: CellValue } | { ok: false } =>
    parseValue(text.trim() === "" ? null : text, column.type, { dateOrder: dateOrders.get(colIndex) });

  // One cell onto a bigger selection: fill every cell of the selection that is in the table.
  if (grid.length === 1 && width === 1 && !isSingleCell(selection)) {
    for (let r = selection.r1; r <= Math.min(selection.r2, rows.length - 1); r += 1) {
      for (let c = selection.c1; c <= Math.min(selection.c2, columns.length - 1); c += 1) {
        const out = convert(grid[0][0] ?? "", columns[c], c);
        if (out.ok) plan.edits.push({ rowIndex: r, column: columns[c], value: out.value });
        else plan.skipped += 1;
      }
    }
    plan.cells = plan.edits.length;
    return plan;
  }

  const newRowAt = new Map<number, RowData>();
  for (let i = 0; i < grid.length; i += 1) {
    const r = selection.r1 + i;
    for (let j = 0; j < grid[i].length; j += 1) {
      const c = selection.c1 + j;
      if (c >= columns.length) {
        plan.clipped = true;
        continue;
      }
      const column = columns[c];
      const out = convert(grid[i][j], column, c);
      if (r < rows.length) {
        if (out.ok) plan.edits.push({ rowIndex: r, column, value: out.value });
        else plan.skipped += 1;
        continue;
      }
      const extra = r - rows.length;
      if (!canAddRows || extra >= PASTE_MAX_NEW_ROWS) {
        plan.clipped = true;
        continue;
      }
      let row = newRowAt.get(extra);
      if (!row) {
        row = Object.fromEntries(columns.map((col) => [col.key, null]));
        newRowAt.set(extra, row);
      }
      if (out.ok) row[column.key] = out.value;
      else plan.skipped += 1;
    }
  }
  plan.newRows = [...newRowAt.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row).filter((row) => Object.values(row).some((v) => v !== null));
  plan.cells = plan.edits.length + plan.newRows.reduce((sum, row) => sum + Object.values(row).filter((v) => v !== null).length, 0);
  return plan;
}
