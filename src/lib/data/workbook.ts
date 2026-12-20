/**
 * Workbooks: spreadsheets that are tabs of one file. Pure helpers shared by the server (naming, checks)
 * and the pages (grouping the list). No database or React in here.
 */
import { COLUMN_TYPES, type ColumnType, type DatasetSummary } from "./types";

/** Most tabs one workbook can have. */
export const MAX_WORKBOOK_TABS = 30;
const NAME_MAX = 120;

/** "Q3_sales.xlsx" -> "Q3 sales". */
export function datasetNameFromFile(filename: string): string {
  const base = filename.replace(/\.[a-z0-9]+$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return (base || "Untitled dataset").slice(0, NAME_MAX);
}

/** "<workbook name> - <tab name>", cut so both halves stay readable at the length limit. */
export function tabDatasetName(base: string, tab: string): string {
  const sheet = tab.replace(/\s+/g, " ").trim();
  if (!sheet) return base.slice(0, NAME_MAX);
  const room = NAME_MAX - 3;
  const sheetPart = sheet.slice(0, Math.max(20, room - base.length));
  return `${base.slice(0, room - sheetPart.length)} - ${sheetPart}`;
}

/** One dataset per sheet is named "<file name> - <sheet name>"; a lone sheet keeps the file name. */
export function sheetDatasetName(filename: string, sheetName: string, multiple: boolean): string {
  const fileName = datasetNameFromFile(filename);
  if (!multiple || !sheetName.replace(/\s+/g, " ").trim()) return fileName;
  return tabDatasetName(fileName, sheetName);
}

/** What a tab's name should look like: one line, no stray spaces, at most 120 characters. Null when nothing is left. */
export function cleanTabName(raw: string): string | null {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
  return name || null;
}

/** True when another tab of the workbook already has this name (capitals do not matter). */
export function tabNameTaken(tabs: readonly { id: string; label: string }[], name: string, exceptId?: string): boolean {
  const wanted = name.trim().toLowerCase();
  return tabs.some((tab) => tab.id !== exceptId && tab.label.trim().toLowerCase() === wanted);
}

/**
 * The name the workbook goes by: its file name, or for a workbook made in the app the sheet it started from
 * (a tab's own name is "<workbook> - <tab>", so the tab part is taken off).
 */
export function workbookBaseName(sourceFilename: string | null, datasetName: string, tabName?: string | null): string {
  if (sourceFilename) return datasetNameFromFile(sourceFilename);
  const suffix = tabName ? ` - ${tabName}` : "";
  if (suffix && datasetName.endsWith(suffix) && datasetName.length > suffix.length) return datasetName.slice(0, -suffix.length);
  return datasetName;
}

export type ListedDataset = DatasetSummary;
export type ListEntry =
  | { kind: "sheet"; dataset: ListedDataset }
  | { kind: "workbook"; id: string; title: string; tabs: ListedDataset[]; rowCount: number; updatedAt: string };

/**
 * The list on My data: ordinary spreadsheets as they are, and the tabs of one workbook together under one entry,
 * placed where its most recently changed tab would have been. A workbook with a single tab left is an ordinary sheet.
 */
export function groupDatasets(datasets: readonly ListedDataset[]): ListEntry[] {
  const byWorkbook = new Map<string, ListedDataset[]>();
  for (const dataset of datasets) {
    const id = dataset.workbook?.id;
    if (id) byWorkbook.set(id, [...(byWorkbook.get(id) ?? []), dataset]);
  }
  const entries: ListEntry[] = [];
  const placed = new Set<string>();
  for (const dataset of datasets) {
    const id = dataset.workbook?.id;
    const tabs = id ? byWorkbook.get(id) : undefined;
    if (!id || !tabs || tabs.length < 2) {
      entries.push({ kind: "sheet", dataset });
      continue;
    }
    if (placed.has(id)) continue;
    placed.add(id);
    const ordered = [...tabs].sort((a, b) => (a.workbook?.position ?? 0) - (b.workbook?.position ?? 0));
    const first = ordered[0];
    entries.push({
      kind: "workbook",
      id,
      title: workbookBaseName(first.sourceFilename, first.name, first.workbook?.tabName),
      tabs: ordered,
      rowCount: ordered.reduce((sum, tab) => sum + tab.rowCount, 0),
      updatedAt: ordered.reduce((latest, tab) => (tab.updatedAt > latest ? tab.updatedAt : latest), ordered[0].updatedAt),
    });
  }
  return entries;
}

/* -------------------------------------------------------------------------- */
/* Tab changes asked for in the assistant                                      */
/* -------------------------------------------------------------------------- */

/** A tab of the open workbook (or the open spreadsheet itself when it has no other tabs). */
export type TabInfo = { id: string; label: string; rowCount: number };

/** A change to the workbook's tabs, proposed by the assistant and applied only after the person confirms. */
export type TabChange =
  | { op: "add"; name: string; columns?: { label: string; type: ColumnType }[] }
  | { op: "rename"; tabId: string; from: string; name: string }
  | { op: "remove"; tabId: string; label: string; rowCount: number; /** Where to go when the open tab is the one removed. */ nextSlug?: string };

const MAX_TAB_COLUMNS = 30;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The tab the model means: its id, or (if it wrote the name instead) its name, capitals aside. */
function findTab(tabs: readonly TabInfo[], ref: unknown): TabInfo | null {
  if (typeof ref !== "string" || ref.trim() === "") return null;
  const wanted = ref.trim();
  return tabs.find((t) => t.id === wanted) ?? tabs.find((t) => t.label.trim().toLowerCase() === wanted.toLowerCase()) ?? null;
}

/** Checks what the model asked for against the real tabs. Returns a sentence the model can act on when it is not valid. */
export function validateTabChange(raw: unknown, tabs: readonly TabInfo[]): { ok: true; plan: TabChange } | { ok: false; error: string } {
  if (!isRecord(raw)) return { ok: false, error: 'A "tab" reply needs a "change" object with an "op" of "add", "rename" or "remove".' };
  switch (raw.op) {
    case "add": {
      const name = typeof raw.name === "string" ? cleanTabName(raw.name) : null;
      if (!name) return { ok: false, error: "A new tab needs a \"name\"." };
      if (tabs.length >= MAX_WORKBOOK_TABS) return { ok: false, error: `A workbook can have up to ${MAX_WORKBOOK_TABS} tabs. Use an "answer" that says so.` };
      if (tabNameTaken(tabs, name)) return { ok: false, error: `There is already a tab called "${name}". Choose another name or use an "answer" to ask the user.` };
      let columns: { label: string; type: ColumnType }[] | undefined;
      if (Array.isArray(raw.columns)) {
        const kept: { label: string; type: ColumnType }[] = [];
        for (const item of raw.columns.slice(0, MAX_TAB_COLUMNS)) {
          if (!isRecord(item) || typeof item.label !== "string" || item.label.trim() === "") continue;
          const type = (COLUMN_TYPES as readonly unknown[]).includes(item.type) ? (item.type as ColumnType) : "text";
          kept.push({ label: item.label.trim().slice(0, 80), type });
        }
        if (kept.length > 0) columns = kept;
      }
      return { ok: true, plan: { op: "add", name, ...(columns ? { columns } : {}) } };
    }
    case "rename": {
      const tab = findTab(tabs, raw.tab);
      if (!tab) return { ok: false, error: 'Use the "id" of one of the TABS listed in the system instructions as "tab".' };
      const name = typeof raw.name === "string" ? cleanTabName(raw.name) : null;
      if (!name) return { ok: false, error: "A rename needs the new \"name\"." };
      if (name === tab.label) return { ok: false, error: `The tab is already called "${name}".` };
      if (tabNameTaken(tabs, name, tab.id)) return { ok: false, error: `There is already a tab called "${name}". Choose another name or use an "answer" to ask the user.` };
      return { ok: true, plan: { op: "rename", tabId: tab.id, from: tab.label, name } };
    }
    case "remove": {
      const tab = findTab(tabs, raw.tab);
      if (!tab) return { ok: false, error: 'Use the "id" of one of the TABS listed in the system instructions as "tab".' };
      if (tabs.length < 2) {
        return { ok: false, error: 'This is the only sheet, so it has no other tab to remove. Use an "answer" that says a whole spreadsheet is deleted from the My data page.' };
      }
      return { ok: true, plan: { op: "remove", tabId: tab.id, label: tab.label, rowCount: tab.rowCount } };
    }
    default:
      return { ok: false, error: 'The "op" of a tab change must be "add", "rename" or "remove".' };
  }
}

/** The sentence shown with the confirm buttons. Written here so every name and number in it is real. */
export function describeTabChange(change: TabChange): string {
  switch (change.op) {
    case "add":
      return `I can add a tab called "${change.name}"${change.columns ? ` with ${change.columns.length} ${change.columns.length === 1 ? "column" : "columns"}` : ""}. Nothing changes until you confirm.`;
    case "rename":
      return `I can rename the tab "${change.from}" to "${change.name}". Nothing changes until you confirm.`;
    case "remove":
      return `I can delete the tab "${change.label}" and its ${change.rowCount.toLocaleString("en-US")} ${change.rowCount === 1 ? "row" : "rows"}. The other tabs stay. This can't be undone, so export it first if you want a copy.`;
  }
}

/** Reads a tab change that came back from the server (or from storage); null when it is not one. */
export function parseTabChange(value: unknown): TabChange | null {
  if (!isRecord(value) || typeof value.op !== "string") return null;
  const str = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
  if (value.op === "add") {
    const name = str(value.name);
    if (!name) return null;
    const columns = Array.isArray(value.columns)
      ? value.columns.flatMap((c) => (isRecord(c) && typeof c.label === "string" && (COLUMN_TYPES as readonly unknown[]).includes(c.type) ? [{ label: c.label, type: c.type as ColumnType }] : []))
      : [];
    return { op: "add", name, ...(columns.length > 0 ? { columns } : {}) };
  }
  if (value.op === "rename") {
    const tabId = str(value.tabId);
    const from = str(value.from);
    const name = str(value.name);
    return tabId && from && name ? { op: "rename", tabId, from, name } : null;
  }
  if (value.op === "remove") {
    const tabId = str(value.tabId);
    const label = str(value.label);
    if (!tabId || !label || typeof value.rowCount !== "number") return null;
    const nextSlug = str(value.nextSlug);
    return { op: "remove", tabId, label, rowCount: value.rowCount, ...(nextSlug ? { nextSlug } : {}) };
  }
  return null;
}
