/**
 * Pure before/after computations for writes, the change log and undo.
 * No I/O here so every rule can be unit-tested without a database.
 *
 * Undo semantics (documented on purpose):
 * - undo of an insert deletes the inserted rows (by id);
 * - undo of a delete re-inserts the rows with the same ids, positions and data;
 * - undo of an update writes the recorded `before` values back. If the row was
 *   edited again after the change, those later edits are overwritten by the
 *   recorded `before`. That is expected: undo means "put this change back as it
 *   was", and the later edit stays visible in the change log.
 */
import { coerceValue } from "./detect";
import { filterRows } from "./engine";
import type { ChangeKind, Column, DataRow, RowActionPlan, RowChange, RowData } from "./types";

/**
 * A change to the columns of a sheet (the assistant adding or deleting one) is logged as a single "update"
 * entry with this pseudo row id; `before` and `after` hold the column list as JSON text. Undo puts the old list back.
 */
export const SCHEMA_ROW_ID = "__schema__";

/** True when a stored change is a column change rather than row edits. */
export function isSchemaChange(changes: StoredChange[]): boolean {
  return changes.length === 1 && changes[0].rowId === SCHEMA_ROW_ID;
}

/** A RowChange as persisted in dataset_changes.changes (adds the row's position). */
export type StoredChange = RowChange & { position?: number };

export type UndoOps = {
  /** Rows to delete (undo of insert). */
  deleteIds: string[];
  /** Rows to re-create with their original id and position (undo of delete). */
  insert: { id: string; position: number | null; data: RowData }[];
  /** Rows whose data goes back to the recorded `before` (undo of update). */
  restore: { id: string; data: RowData }[];
};

function sameValue(a: unknown, b: unknown): boolean {
  return a === b || (a == null && b == null);
}

/** True when `after` differs from `before` in at least one of `keys`. */
export function rowDiffers(before: RowData, after: RowData, keys: string[]): boolean {
  return keys.some((k) => !sameValue(before[k], after[k]));
}

/**
 * The exact row changes a plan would make on the current rows. Update rows
 * that already hold the requested values are skipped, so `affected` only counts
 * real changes. `newId` supplies ids for inserted rows (use `() => null` for a preview).
 */
export function planChanges(
  plan: RowActionPlan,
  rows: DataRow[],
  columns: Column[],
  options: { nextPosition: number; newId: () => string | null },
): StoredChange[] {
  if (plan.kind === "insert") {
    return plan.rows.map((data, i) => ({
      rowId: options.newId(),
      before: null,
      after: { ...data },
      position: options.nextPosition + i,
    }));
  }

  const matched = filterRows(rows, plan.where, columns);
  if (plan.kind === "delete") {
    return matched.map((row) => ({ rowId: row.id, before: { ...row.data }, after: null, position: row.position }));
  }

  const keys = Object.keys(plan.set);
  const out: StoredChange[] = [];
  for (const row of matched) {
    const after: RowData = { ...row.data, ...plan.set };
    if (!rowDiffers(row.data, after, keys)) continue;
    out.push({ rowId: row.id, before: { ...row.data }, after, position: row.position });
  }
  return out;
}

export function changeKindOf(plan: RowActionPlan): Exclude<ChangeKind, "import" | "undo"> {
  return plan.kind;
}

/** What to write to reverse a recorded change. */
export function invertChanges(kind: ChangeKind, changes: StoredChange[]): UndoOps {
  const ops: UndoOps = { deleteIds: [], insert: [], restore: [] };
  for (const c of changes) {
    if (kind === "insert") {
      if (c.rowId) ops.deleteIds.push(c.rowId);
    } else if (kind === "delete") {
      if (c.rowId && c.before) ops.insert.push({ id: c.rowId, position: c.position ?? null, data: c.before });
    } else if (kind === "update") {
      if (c.rowId && c.before) ops.restore.push({ id: c.rowId, data: c.before });
    }
  }
  return ops;
}

/** The change record's own `changes` for an undo: the original with before/after swapped. */
export function swapChanges(changes: StoredChange[]): StoredChange[] {
  return changes.map((c) => ({ rowId: c.rowId, before: c.after, after: c.before, ...(c.position !== undefined ? { position: c.position } : {}) }));
}

export function undoAffected(ops: UndoOps): number {
  return ops.deleteIds.length + ops.insert.length + ops.restore.length;
}

function isRowData(v: unknown): v is RowData {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Defensive parse of the jsonb column back into StoredChange[] (drops malformed entries). */
export function parseStoredChanges(json: unknown): StoredChange[] {
  if (!Array.isArray(json)) return [];
  const out: StoredChange[] = [];
  for (const item of json) {
    if (typeof item !== "object" || item === null) continue;
    const r = item as Record<string, unknown>;
    out.push({
      rowId: typeof r.rowId === "string" ? r.rowId : null,
      before: isRowData(r.before) ? r.before : null,
      after: isRowData(r.after) ? r.after : null,
      ...(typeof r.position === "number" ? { position: r.position } : {}),
    });
  }
  return out;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Rows whose stored values change when column types change (for example text
 * -> number). Values that don't fit the new type are kept as they were.
 */
export function recoerceRows(rows: DataRow[], previous: Column[], next: Column[]): { id: string; position: number; data: RowData }[] {
  const prevType = new Map(previous.map((c) => [c.key, c.type]));
  const changed = next.filter((c) => prevType.has(c.key) && prevType.get(c.key) !== c.type);
  if (changed.length === 0) return [];
  const out: { id: string; position: number; data: RowData }[] = [];
  for (const row of rows) {
    const data: RowData = { ...row.data };
    let dirty = false;
    for (const col of changed) {
      const before = row.data[col.key];
      const after = coerceValue(before, col.type);
      if (!sameValue(before, after)) {
        data[col.key] = after;
        dirty = true;
      }
    }
    if (dirty) out.push({ id: row.id, position: row.position, data });
  }
  return out;
}
