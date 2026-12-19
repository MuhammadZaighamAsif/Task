import type { Column, DataRow } from "@/lib/data/types";
import { formatCell } from "./format";

/** Pixels the header needs besides the name: type icon, sparkle and menu buttons, padding. */
const HEADER_EXTRA = 118;
const CHAR_WIDTH = 7.6;
const CELL_PADDING = 28;
export const AUTO_MIN_WIDTH = 104;
export const AUTO_MAX_WIDTH = 360;
/** How many rows are looked at; enough to size a column without reading a 20,000-row sheet. */
const SAMPLE_ROWS = 120;

/**
 * A comfortable starting width for each column, from the length of its name and
 * of what is in it, so short columns stay narrow and long ones are not cut off.
 */
export function autoColumnWidths(columns: readonly Column[], rows: readonly DataRow[]): Record<string, number> {
  const sample = rows.slice(0, SAMPLE_ROWS);
  const out: Record<string, number> = {};
  for (const column of columns) {
    let longest = 0;
    for (const row of sample) {
      const text = formatCell(row.data[column.key], column.type, column.currency);
      if (text.length > longest) longest = text.length;
    }
    const forHeader = column.label.length * CHAR_WIDTH + HEADER_EXTRA;
    const forContent = longest * CHAR_WIDTH + CELL_PADDING;
    out[column.key] = Math.round(Math.min(AUTO_MAX_WIDTH, Math.max(AUTO_MIN_WIDTH, forHeader, forContent)));
  }
  return out;
}
