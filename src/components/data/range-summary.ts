import type { CellRange } from "./cell-range";
import type { Column, DataRow } from "@/lib/data/types";

/**
 * The numbers in a block of selected cells, like the status bar of a desktop spreadsheet.
 * Only real numbers in number and currency columns count: text that looks like a number is left out,
 * so the figures always agree with what the table's own filters and totals would say.
 */
export type RangeSummary = { count: number; sum: number; average: number; min: number; max: number };

export function summarizeRange(range: CellRange, rows: readonly DataRow[], columns: readonly Column[]): RangeSummary | null {
  let count = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let r = Math.max(0, range.r1); r <= Math.min(range.r2, rows.length - 1); r += 1) {
    for (let c = Math.max(0, range.c1); c <= Math.min(range.c2, columns.length - 1); c += 1) {
      const column = columns[c];
      if (column.type !== "number" && column.type !== "currency") continue;
      const value = rows[r].data[column.key];
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      count += 1;
      sum += value;
      if (value < min) min = value;
      if (value > max) max = value;
    }
  }
  // Round away floating point noise (0.1 + 0.2) the same way the answers do.
  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  return count === 0 ? null : { count, sum: round(sum), average: round(sum / count), min, max };
}
