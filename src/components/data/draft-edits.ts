import type { CellValue } from "@/lib/data/types";

/**
 * Cell edits that have been typed but not saved yet. They live in the browser until the reader saves
 * (button or Ctrl+S) or discards them. Ctrl+Z walks them back and Ctrl+Y (or Ctrl+Shift+Z) brings them back.
 *
 * `drafts` maps a row id to the cells changed in that row. `stack` remembers, for each edit, what the
 * cell held in the drafts before and after it (undefined = no draft), so undo and redo restore it exactly.
 * Edits made together (one paste) share a `group` and are undone and redone as one step.
 */
export type DraftEntry = {
  rowId: string;
  colKey: string;
  before: CellValue | undefined;
  after: CellValue | undefined;
  group?: number;
};

export type DraftState = {
  drafts: Record<string, Record<string, CellValue>>;
  stack: DraftEntry[];
  /** Edits that were undone and can be redone. Any new edit clears it. */
  redo: DraftEntry[];
};

export const EMPTY_DRAFTS: DraftState = { drafts: {}, stack: [], redo: [] };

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

/** One cell to change. `saved` is what the cell holds on the server. */
export type DraftEdit = { rowId: string; colKey: string; saved: CellValue | undefined; value: CellValue };

let nextGroup = 1;

/**
 * Record several edits as ONE undo step (a paste, a range cleared). Cells that already hold the value are skipped;
 * when nothing changes the same state is returned.
 */
export function stageDrafts(state: DraftState, edits: readonly DraftEdit[]): DraftState {
  const group = nextGroup++;
  let drafts = state.drafts;
  const added: DraftEntry[] = [];
  for (const edit of edits) {
    const current = drafts[edit.rowId]?.[edit.colKey];
    const shown = current === undefined ? edit.saved : current;
    if (same(shown, edit.value)) continue;
    const after = same(edit.saved, edit.value) ? undefined : edit.value;
    drafts = setDraft(drafts, edit.rowId, edit.colKey, after);
    added.push({ rowId: edit.rowId, colKey: edit.colKey, before: current, after, group });
  }
  if (added.length === 0) return state;
  return { drafts, stack: [...state.stack, ...added], redo: [] };
}

/** Record an edit. `saved` is what the cell holds on the server; typing the saved value again removes the draft. */
export function stageDraft(state: DraftState, rowId: string, colKey: string, saved: CellValue | undefined, value: CellValue): DraftState {
  return stageDrafts(state, [{ rowId, colKey, saved, value }]);
}

/** Take back the latest edit, or the whole paste it belonged to. */
export function undoDraft(state: DraftState): DraftState {
  const last = state.stack[state.stack.length - 1];
  if (!last) return state;
  const take = last.group === undefined ? 1 : state.stack.filter((e) => e.group === last.group).length;
  const undone = state.stack.slice(state.stack.length - take);
  let drafts = state.drafts;
  for (const entry of [...undone].reverse()) drafts = setDraft(drafts, entry.rowId, entry.colKey, entry.before);
  return { drafts, stack: state.stack.slice(0, state.stack.length - take), redo: [...state.redo, ...undone] };
}

/** Bring back what Undo took back. */
export function redoDraft(state: DraftState): DraftState {
  const next = state.redo[state.redo.length - 1];
  if (!next) return state;
  const take = next.group === undefined ? 1 : state.redo.filter((e) => e.group === next.group).length;
  const again = state.redo.slice(state.redo.length - take);
  let drafts = state.drafts;
  for (const entry of again) drafts = setDraft(drafts, entry.rowId, entry.colKey, entry.after);
  return { drafts, stack: [...state.stack, ...again], redo: state.redo.slice(0, state.redo.length - take) };
}

/** Forget the drafts of some rows (after they are saved, or when the rows are gone). */
export function dropRows(state: DraftState, rowIds: readonly string[]): DraftState {
  if (rowIds.length === 0) return state;
  const gone = new Set(rowIds);
  const drafts = Object.fromEntries(Object.entries(state.drafts).filter(([id]) => !gone.has(id)));
  return { drafts, stack: state.stack.filter((entry) => !gone.has(entry.rowId)), redo: state.redo.filter((entry) => !gone.has(entry.rowId)) };
}

/** Forget the drafts of one column (when the column is deleted). */
export function dropColumn(state: DraftState, colKey: string): DraftState {
  let drafts = state.drafts;
  for (const [rowId, cells] of Object.entries(state.drafts)) {
    if (colKey in cells) drafts = setDraft(drafts, rowId, colKey, undefined);
  }
  return { drafts, stack: state.stack.filter((entry) => entry.colKey !== colKey), redo: state.redo.filter((entry) => entry.colKey !== colKey) };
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
