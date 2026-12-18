import type { Column, RowData } from "@/lib/data/types";
import { parseInput } from "./format";

/** Turn the form's raw text into row data, or per-column errors. Empty fields are left out. */
export function buildRowData(
  columns: readonly Column[],
  values: Record<string, string>,
): { ok: true; data: RowData } | { ok: false; errors: Record<string, string>; empty: boolean } {
  const data: RowData = {};
  const errors: Record<string, string> = {};
  for (const column of columns) {
    const parsed = parseInput(values[column.key] ?? "", column.type);
    if (!parsed.ok) errors[column.key] = parsed.error;
    else if (parsed.value !== null) data[column.key] = parsed.value;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors, empty: false };
  if (Object.keys(data).length === 0) return { ok: false, errors: {}, empty: true };
  return { ok: true, data };
}
