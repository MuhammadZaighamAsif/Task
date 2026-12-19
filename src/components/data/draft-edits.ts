import type { CellValue } from "@/lib/data/types";

/**
 * Cell edits that have been typed but not saved yet. They live in the browser until the reader saves
 * (button or Ctrl+S) or discards them, and Ctrl+Z walks them back one at a time.
 *
 * `drafts` maps a row id to the cells changed in that row. `stack` remembers, for each edit, what the
 * cell held in the drafts before it (undefined = no draft), so undo restores it exactly.
 */
export type DraftState = {
  drafts: Record<string, Record<string, CellValue>>;
  stack: { rowId: string; colKey: string; before: CellValue | undefined }[];
};

export const EMPTY_DRAFTS: DraftState = { drafts: {}, stack: [] };

function same(a: CellValue | undefined, b: CellValue | undefined): boolean {
  return a === b || (a == null && b == null);
}

function setDraft(drafts: DraftState["drafts"], rowId: string, colKey: string, value: CellValue | undefined): DraftState["drafts"] {
  const row = { ...(drafts[rowId] ?? {}) };
  if (value === undefined) delete row[colKey];
  else row[colKey] = value;
  const next = { ...drafts };
  if (Object.keys(row).length === 0) delete next[rowId];
  else next[rowId] = row;
  return next;
}

/** Record an edit. `saved` is what the cell holds on the server; typing the saved value again removes the draft. */
export function stageDraft(state: DraftState, rowId: string, colKey: string, saved: CellValue | undefined, value: CellValue): DraftState {
  const current = state.drafts[rowId]?.[colKey];
  const shown = current === undefined ? saved : current;
  if (same(shown, value)) return state;
  const next = same(saved, value) ? undefined : value;
  return {
    drafts: setDraft(state.drafts, rowId, colKey, next),
    stack: [...state.stack, { rowId, colKey, before: current }],
  };
}

/** Take back the latest edit. */
export function undoDraft(state: DraftState): DraftState {
  const last = state.stack[state.stack.length - 1];
  if (!last) return state;
  return { drafts: setDraft(state.drafts, last.rowId, last.colKey, last.before), stack: state.stack.slice(0, -1) };
}

/** Forget the drafts of some rows (after they are saved, or when the rows are gone). */
export function dropRows(state: DraftState, rowIds: readonly string[]): DraftState {
  if (rowIds.length === 0) return state;
  const gone = new Set(rowIds);
  const drafts = Object.fromEntries(Object.entries(state.drafts).filter(([id]) => !gone.has(id)));
  return { drafts, stack: state.stack.filter((entry) => !gone.has(entry.rowId)) };
}

/** Forget the drafts of one column (when the column is deleted). */
export function dropColumn(state: DraftState, colKey: string): DraftState {
  let drafts = state.drafts;
  for (const [rowId, cells] of Object.entries(state.drafts)) {
    if (colKey in cells) drafts = setDraft(drafts, rowId, colKey, undefined);
  }
  return { drafts, stack: state.stack.filter((entry) => entry.colKey !== colKey) };
}

export function draftCount(state: DraftState): number {
  return Object.values(state.drafts).reduce((sum, cells) => sum + Object.keys(cells).length, 0);
}

/** Cells with a draft, as "rowId:colKey", for highlighting. */
export function draftCellKeys(state: DraftState): Set<string> {
  const keys = new Set<string>();
  for (const [rowId, cells] of Object.entries(state.drafts)) for (const colKey of Object.keys(cells)) keys.add(`${rowId}:${colKey}`);
  return keys;
}
