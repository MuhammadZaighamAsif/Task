import type { SheetSummary } from "@/lib/data/parse";

/** Why a sheet can't be ticked: it can't be read, or it has more rows than the plan allows. */
export type SheetBlock = "unusable" | "rows" | null;

export function sheetBlock(sheet: SheetSummary, rowLimit: number): SheetBlock {
  if (sheet.status === "unusable") return "unusable";
  if (sheet.rowCount > rowLimit) return "rows";
  return null;
}

/** Sheets worth showing: everything except empty ones. */
export function visibleSheets(sheets: SheetSummary[]): SheetSummary[] {
  return sheets.filter((s) => s.status !== "empty");
}

/** True when a workbook needs the picker: more than one sheet with data. */
export function needsPicker(sheets: SheetSummary[]): boolean {
  return visibleSheets(sheets).length > 1;
}

/** Names of sheets that can be imported, in workbook order. */
export function importableSheets(sheets: SheetSummary[], rowLimit: number): string[] {
  return visibleSheets(sheets)
    .filter((s) => sheetBlock(s, rowLimit) === null)
    .map((s) => s.name);
}

/** Everything importable, up to the plan's room. */
export function defaultSelection(sheets: SheetSummary[], rowLimit: number, remaining: number): string[] {
  return importableSheets(sheets, rowLimit).slice(0, Math.max(0, remaining));
}

/** Flip one sheet. Ticking past the plan's room is ignored. */
export function toggleSheet(selected: string[], name: string, remaining: number): string[] {
  if (selected.includes(name)) return selected.filter((n) => n !== name);
  return selected.length >= remaining ? selected : [...selected, name];
}
