import type { CellValue, Column, DataRow } from "@/lib/data/types";
import type { CellRange } from "./cell-range";

export type FillEdit = { rowIndex: number; column: Column; value: CellValue };

/**
 * Fill down (Ctrl+D), the way Google Sheets does it. With two or more rows selected, the top row is copied
 * into every row below it, column by column. With a single row selected, the row above is copied into it.
 * Values stay in their own column, so nothing needs converting. Cells that already hold that value are left
 * alone, and rows past the end of the table (the "type to add a row" line) are never filled.
 */
export function planFillDown(range: CellRange, rows: readonly DataRow[], columns: readonly Column[]): FillEdit[] {
  const lastRow = rows.length - 1;
  const multiRow = range.r2 > range.r1;
  const sourceRow = multiRow ? range.r1 : range.r1 - 1;
  const firstTarget = multiRow ? range.r1 + 1 : range.r1;
  const lastTarget = Math.min(range.r2, lastRow);
  if (sourceRow < 0 || sourceRow > lastRow || firstTarget > lastTarget) return [];

  const edits: FillEdit[] = [];
  for (let c = range.c1; c <= Math.min(range.c2, columns.length - 1); c += 1) {
    const column = columns[c];
    const value = rows[sourceRow].data[column.key] ?? null;
    for (let r = firstTarget; r <= lastTarget; r += 1) {
      if ((rows[r].data[column.key] ?? null) !== value) edits.push({ rowIndex: r, column, value });
    }
  }
  return edits;
}
