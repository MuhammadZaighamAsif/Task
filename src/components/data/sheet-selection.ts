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

/** True when a workbook needs the picker: more than one sheet with data that is not hidden in the workbook. */
export function needsPicker(sheets: SheetSummary[]): boolean {
  return visibleSheets(sheets).filter((s) => !s.hidden).length > 1;
}

/** Names of sheets that can be imported, in workbook order. */
export function importableSheets(sheets: SheetSummary[], rowLimit: number): string[] {
  return visibleSheets(sheets)
    .filter((s) => sheetBlock(s, rowLimit) === null)
    .map((s) => s.name);
}

/** Sheets ticked to begin with: importable ones that are not hidden in the workbook. */
export function defaultCandidates(sheets: SheetSummary[], rowLimit: number): string[] {
  const hidden = new Set(sheets.filter((s) => s.hidden).map((s) => s.name));
  return importableSheets(sheets, rowLimit).filter((name) => !hidden.has(name));
}

/** What is ticked to begin with, up to the plan's room. Hidden sheets are listed but left unticked. */
export function defaultSelection(sheets: SheetSummary[], rowLimit: number, remaining: number): string[] {
  return defaultCandidates(sheets, rowLimit).slice(0, Math.max(0, remaining));
}

/** Flip one sheet. Ticking past the plan's room is ignored. */
export function toggleSheet(selected: string[], name: string, remaining: number): string[] {
  if (selected.includes(name)) return selected.filter((n) => n !== name);
  return selected.length >= remaining ? selected : [...selected, name];
}
