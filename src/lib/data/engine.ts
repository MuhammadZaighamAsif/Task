/**
 * Query and action engine. Pure and deterministic: every number the assistant
 * reports is computed here, never by the model.
 *
 * Semantics:
 * - text/email/phone/url: case-insensitive, trimmed comparison
 * - number/currency: numeric comparison
 * - date: compared as ISO `YYYY-MM-DD` strings
 * - boolean: true/false (yes/no/y/n accepted)
 * - a cell that doesn't fit its column type (kept as text on import) never
 *   matches a numeric/date comparison, but still matches `contains`/`is_empty`.
 *
 * The pseudo column `__id` (ROW_ID_COLUMN) targets rows by id. It supports
 * eq/neq/in only and is how row edits and health-check fixes address exact rows.
 */
import { plural } from "@/lib/plural";
import { isRecord } from "@/lib/utils";
import { uniqueColumnKey } from "./blank";
import { isEmptyCell, parseBooleanText, parseDateText, parseNumeric, parseValue } from "./detect";
import {
  COLUMN_TYPES,
  COMPARE_MODES,
  FILTER_OPS,
  type ActionPlan,
  type AggregateFn,
  type CellValue,
  type Column,
  type ColumnType,
  type ComparePlan,
  type CompareMode,
  type CopyRowsPlan,
  type DataRow,
  type DateBucket,
  type Filter,
  type FilterOp,
  type QueryPlan,
  type QueryResult,
  type ResultColumn,
  type RowData,
  type Where,
} from "./types";

export const ROW_ID_COLUMN = "__id";
export const MAX_INSERT_ROWS = 200;
export const DEFAULT_QUERY_LIMIT = 50;
export const MAX_QUERY_LIMIT = 500;
export const MAX_GROUPS = 20;
/** Most months (or years) kept when grouping by a date bucket: the most recent ones. */
export const MAX_DATE_BUCKETS = 60;
/** Distinct values listed for "only in the other sheet". */
export const MAX_COMPARE_VALUES = 20;
const MAX_FILTERS = 20;
const MAX_IN_VALUES = 500;
const MAX_ID_VALUES = 20_000;

type Check<T> = { ok: true } & T;
type Failure = { ok: false; error: string };

// ---------------------------------------------------------------------------
// Comparison primitives
// ---------------------------------------------------------------------------

type Comparable = number | string | boolean;

function comparable(raw: unknown, type: ColumnType): Comparable | null {
  if (raw === null || raw === undefined) return null;
  switch (type) {
    case "number":
    case "currency":
      if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
      if (typeof raw === "string") return parseNumeric(raw)?.value ?? null;
      return null;
    case "date":
      return typeof raw === "string" ? parseDateText(raw) : null;
    case "boolean":
      if (typeof raw === "boolean") return raw;
      if (typeof raw === "string") return parseBooleanText(raw);
      return null;
    default:
      if (typeof raw === "string") return raw.trim().toLowerCase();
      return String(raw).toLowerCase();
  }
}

function compare(a: Comparable, b: Comparable): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

const ROW_ID_COLUMN_DEF: Column = { key: ROW_ID_COLUMN, label: "Row", type: "text" };

type CellGetter = (key: string) => CellValue | undefined;

function matchFilter(cell: CellValue | undefined, filter: Filter, column: Column): boolean {
  const empty = isEmptyCell(cell);
  const { op, value } = filter;

  if (op === "is_empty") return empty;
  if (op === "not_empty") return !empty;

  const valueIsEmpty = value === null || value === undefined || (typeof value === "string" && value.trim() === "");

  if (op === "contains" || op === "not_contains") {
    const needle = valueIsEmpty || Array.isArray(value) ? "" : String(value).trim().toLowerCase();
    const hay = empty ? "" : String(cell).toLowerCase();
    const hit = needle === "" ? !empty : hay.includes(needle);
    return op === "contains" ? hit : !hit;
  }

  const eq = (v: CellValue | undefined): boolean => {
    if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return empty;
    if (empty) return false;
    const c = comparable(cell, column.type);
    const t = comparable(v, column.type);
    return c !== null && t !== null && c === t;
  };

  if (op === "eq") return !Array.isArray(value) && eq(value);
  if (op === "neq") return Array.isArray(value) || !eq(value);
  if (op === "in") {
    const list = Array.isArray(value) ? value : valueIsEmpty ? [] : [value as CellValue];
    return list.some((v) => eq(v));
  }

  // gt, gte, lt, lte
  if (empty || valueIsEmpty || Array.isArray(value) || column.type === "boolean") return false;
  const c = comparable(cell, column.type);
  const t = comparable(value, column.type);
  if (c === null || t === null) return false;
  const diff = compare(c, t);
  if (op === "gt") return diff > 0;
  if (op === "gte") return diff >= 0;
  if (op === "lt") return diff < 0;
  return diff <= 0;
}

function compileWhere(where: Where, columns: Column[]): (get: CellGetter) => boolean {
  if (where.filters.length === 0) return () => true;
  const byKey = new Map<string, Column>(columns.map((c) => [c.key, c]));
  byKey.set(ROW_ID_COLUMN, ROW_ID_COLUMN_DEF);
  const tests = where.filters.map((f) => ({ filter: f, column: byKey.get(f.column) }));
  const all = where.match !== "any";
  return (get) => {
    for (const { filter, column } of tests) {
      const hit = column ? matchFilter(get(filter.column), filter, column) : false;
      if (all && !hit) return false;
      if (!all && hit) return true;
    }
    return all;
  };
}

/**
 * Does a row's data satisfy the filters? No filters matches everything.
 * To match on the row id, include `__id` in `data`.
 */
export function evaluateWhere(data: RowData, where: Where, columns: Column[]): boolean {
  return compileWhere(where, columns)((key) => data[key]);
}

/** Rows (with their ids) that satisfy a Where, in their original order. */
export function filterRows(rows: DataRow[], where: Where, columns: Column[]): DataRow[] {
  const test = compileWhere(where, columns);
  return rows.filter((row) => test((key) => (key === ROW_ID_COLUMN ? row.id : row.data[key])));
}

// ---------------------------------------------------------------------------
// Running queries
// ---------------------------------------------------------------------------

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export function sortRows(rows: DataRow[], column: Column, direction: "asc" | "desc"): DataRow[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const ca = comparable(a.data[column.key], column.type);
    const cb = comparable(b.data[column.key], column.type);
    if (ca === null && cb === null) return a.position - b.position;
    if (ca === null) return 1; // empty values always last
    if (cb === null) return -1;
    const diff = compare(ca, cb);
    return diff !== 0 ? sign * diff : a.position - b.position;
  });
}

function aggregateLabel(fn: AggregateFn, column: Column | undefined, scope: string | null): string {
  const name = column?.label ?? "rows";
  // `scope` names the filter that was applied ("Status is Overdue"), so the
  // label says what was actually measured instead of implying the whole table.
  const suffix = scope ? ` where ${scope}` : "";
  switch (fn) {
    case "count":
      return column
        ? `Number of rows with a ${column.label}${suffix}`
        : `Number of rows${suffix}`;
    case "sum":
      return `Total ${name}${suffix}`;
    case "avg":
      return `Average ${name}${suffix}`;
    case "min":
      return `Lowest ${name}${suffix}`;
    case "max":
      return `Highest ${name}${suffix}`;
  }
}

function aggregateValues(fn: AggregateFn, rows: DataRow[], column: Column | undefined): number | null {
  if (fn === "count") {
    if (!column) return rows.length;
    return rows.filter((r) => !isEmptyCell(r.data[column.key])).length;
  }
  if (!column) return null;
  const nums: number[] = [];
  for (const r of rows) {
    const n = comparable(r.data[column.key], "number");
    if (typeof n === "number") nums.push(n);
  }
  if (fn === "sum") return round6(nums.reduce((a, b) => a + b, 0));
  if (nums.length === 0) return null;
  if (fn === "avg") return round6(nums.reduce((a, b) => a + b, 0) / nums.length);
  if (fn === "min") return Math.min(...nums);
  return Math.max(...nums);
}

/** Matching rows whose cell has something in it that isn't a number, so a sum, average, lowest or highest leaves it out. */
function skippedNonNumbers(fn: AggregateFn, rows: DataRow[], column: Column | undefined): number {
  if (fn === "count" || !column) return 0;
  let skipped = 0;
  for (const r of rows) {
    const cell = r.data[column.key];
    if (!isEmptyCell(cell) && typeof comparable(cell, "number") !== "number") skipped += 1;
  }
  return skipped;
}

function groupKeyOf(value: CellValue | undefined, type: ColumnType): { id: string; key: CellValue } {
  if (isEmptyCell(value)) return { id: "\u0000empty", key: null };
  const c = comparable(value, type);
  return { id: String(c ?? value), key: typeof value === "string" ? value.trim() : (value as CellValue) };
}

/** "2026-03" / "2026" for a date cell, or the empty group when it isn't a date. */
function bucketKeyOf(value: CellValue | undefined, bucket: DateBucket): { id: string; key: CellValue } {
  const iso = typeof value === "string" ? parseDateText(value) : null;
  if (!iso) return { id: "\u0000empty", key: null };
  const key = bucket === "year" ? iso.slice(0, 4) : iso.slice(0, 7);
  return { id: key, key };
}

function resultColumn(column: Column | undefined): ResultColumn | undefined {
  return column ? { label: column.label, type: column.type, ...(column.currency ? { currency: column.currency } : {}) } : undefined;
}

/** The filters of a plan as plain data (absent when there are none), kept on the result. */
function whereOf(plan: Where): { where: { filters: Filter[]; match: Where["match"] } } | Record<string, never> {
  return plan.filters.length > 0 ? { where: { filters: plan.filters.map((f) => ({ ...f })), match: plan.match } } : {};
}

/** Run a validated query over rows. `total` is always the full match count. */
export function runQuery(rows: DataRow[], columns: Column[], plan: QueryPlan): QueryResult {
  const matched = filterRows(rows, plan, columns);
  const byKey = new Map(columns.map((c) => [c.key, c]));

  if (plan.aggregate) {
    const { fn, column: colKey, groupBy } = plan.aggregate;
    const column = colKey ? byKey.get(colKey) : undefined;
    const scope = plan.filters.length > 0 ? describeWhere(plan, columns) : null;
    const label = aggregateLabel(fn, column, scope);

    if (groupBy) {
      const groupCol = byKey.get(groupBy);
      if (groupCol) {
        const bucket = groupCol.type === "date" ? plan.aggregate.bucket : undefined;
        const groups = new Map<string, { key: CellValue; rows: DataRow[] }>();
        for (const row of matched) {
          const { id, key } = bucket
            ? bucketKeyOf(row.data[groupCol.key], bucket)
            : groupKeyOf(row.data[groupCol.key], groupCol.type);
          const g = groups.get(id);
          if (g) g.rows.push(row);
          else groups.set(id, { key, rows: [row] });
        }
        const out: { key: CellValue; value: number }[] = [];
        let skipped = 0;
        for (const g of groups.values()) {
          const value = aggregateValues(fn, g.rows, column);
          if (value !== null) out.push({ key: g.key, value });
          skipped += skippedNonNumbers(fn, g.rows, column);
        }
        let kept: { key: CellValue; value: number }[];
        if (bucket) {
          // A time series reads left to right: oldest first, the most recent buckets, undated rows last.
          const dated = out.filter((g) => g.key !== null).sort((a, b) => String(a.key).localeCompare(String(b.key)));
          kept = [...dated.slice(-MAX_DATE_BUCKETS), ...out.filter((g) => g.key === null)];
        } else {
          out.sort((a, b) => b.value - a.value || String(a.key ?? "").localeCompare(String(b.key ?? "")));
          kept = out.slice(0, MAX_GROUPS);
        }
        const groupMeta = resultColumn(groupCol);
        const valueMeta = resultColumn(column);
        return {
          kind: "groups",
          label: `${label} by ${groupCol.label}${bucket ? ` (per ${bucket})` : ""}`,
          groups: kept,
          ...(groupMeta ? { groupColumn: { ...groupMeta, ...(bucket ? { bucket } : {}) } } : {}),
          ...(valueMeta ? { valueColumn: valueMeta } : {}),
          fn,
          plan: { filters: plan.filters.map((f) => ({ ...f })), match: plan.match, aggregate: { ...plan.aggregate } },
          ...(skipped > 0 ? { skipped } : {}),
          matched: matched.length,
          outOf: rows.length,
          ...whereOf(plan),
        };
      }
    }
    const skipped = skippedNonNumbers(fn, matched, column);
    const valueMeta = fn === "count" ? undefined : resultColumn(column);
    return {
      kind: "value",
      label,
      value: aggregateValues(fn, matched, column),
      ...(valueMeta ? { valueColumn: valueMeta } : {}),
      ...(skipped > 0 ? { skipped } : {}),
      matched: matched.length,
      outOf: rows.length,
      ...whereOf(plan),
    };
  }

  const sortCol = plan.sort ? byKey.get(plan.sort.column) : undefined;
  const ordered = plan.sort && sortCol ? sortRows(matched, sortCol, plan.sort.direction) : matched;
  const limit = clampInt(plan.limit, 1, MAX_QUERY_LIMIT) ?? DEFAULT_QUERY_LIMIT;
  return {
    kind: "rows",
    total: matched.length,
    rows: ordered.slice(0, limit),
    columns,
    ...(plan.sort && sortCol ? { sort: plan.sort } : {}),
    ...(plan.filters.length > 0 ? { scope: describeWhere(plan, columns) } : {}),
    ...whereOf(plan),
    outOf: rows.length,
  };
}

function clampInt(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const TYPE_NOUNS: Record<ColumnType, string> = {
  text: "text",
  number: "a number",
  currency: "an amount",
  date: "a date (like 2025-03-31)",
  boolean: "yes or no",
  email: "an email address",
  phone: "a phone number",
  url: "a web address",
};

function columnList(columns: Column[]): string {
  return columns.map((c) => c.label).join(", ");
}

/** Find a column by key, then by label (case-insensitive). */
export function resolveColumn(ref: unknown, columns: Column[]): Column | null {
  if (typeof ref !== "string") return null;
  const r = ref.trim();
  if (!r) return null;
  return (
    columns.find((c) => c.key === r) ??
    columns.find((c) => c.label.toLowerCase() === r.toLowerCase()) ??
    columns.find((c) => c.key === r.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")) ??
    null
  );
}

function unknownColumn(ref: unknown, columns: Column[]): Failure {
  const shown = typeof ref === "string" ? `"${ref.slice(0, 60)}"` : "that";
  return { ok: false, error: `There's no column called ${shown}. The columns are: ${columnList(columns)}.` };
}

function valueText(raw: unknown): string {
  if (typeof raw === "string") return `"${raw.slice(0, 60)}"`;
  return String(raw);
}

function strictValue(column: Column, raw: unknown): Check<{ value: CellValue }> | Failure {
  const parsed = parseValue(raw, column.type);
  if (parsed.ok) return { ok: true, value: parsed.value };
  return { ok: false, error: `${column.label} should be ${TYPE_NOUNS[column.type]}, but ${valueText(raw)} isn't.` };
}

function validateFilter(raw: unknown, columns: Column[]): Check<{ filter: Filter }> | Failure {
  if (!isRecord(raw)) return { ok: false, error: "Each filter needs a column, an operator and a value." };
  const op = raw.op;
  if (typeof op !== "string" || !(FILTER_OPS as readonly string[]).includes(op)) {
    return { ok: false, error: `"${String(op).slice(0, 30)}" isn't a filter we support. Use one of: ${FILTER_OPS.join(", ")}.` };
  }
  const filterOp = op as FilterOp;

  if (raw.column === ROW_ID_COLUMN) {
    if (!["eq", "neq", "in"].includes(filterOp)) return { ok: false, error: "Rows can only be selected by id with eq, neq or in." };
    const list = Array.isArray(raw.value) ? raw.value : [raw.value];
    if (list.length === 0 || list.length > MAX_ID_VALUES || !list.every((v) => typeof v === "string" && v.length > 0 && v.length <= 64)) {
      return { ok: false, error: "That row selection isn't valid." };
    }
    const ids = (list as string[]).map((v) => v.toLowerCase());
    return { ok: true, filter: { column: ROW_ID_COLUMN, op: filterOp, value: filterOp === "in" ? ids : ids[0] } };
  }

  const column = resolveColumn(raw.column, columns);
  if (!column) return unknownColumn(raw.column, columns);

  if (filterOp === "is_empty" || filterOp === "not_empty") {
    return { ok: true, filter: { column: column.key, op: filterOp } };
  }

  const v = raw.value;
  if (filterOp === "contains" || filterOp === "not_contains") {
    if ((typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") || String(v).trim() === "") {
      return { ok: false, error: `Tell me what text to look for in ${column.label}.` };
    }
    return { ok: true, filter: { column: column.key, op: filterOp, value: String(v).trim() } };
  }

  if (filterOp === "in") {
    const list = Array.isArray(v) ? v : v === undefined ? [] : [v];
    if (list.length === 0) return { ok: false, error: `Give at least one value to match in ${column.label}.` };
    if (list.length > MAX_IN_VALUES) return { ok: false, error: `That list is too long (the limit is ${MAX_IN_VALUES} values).` };
    const out: CellValue[] = [];
    for (const item of list) {
      const r = strictValue(column, item);
      if (!r.ok) return r;
      out.push(r.value);
    }
    return { ok: true, filter: { column: column.key, op: "in", value: out } };
  }

  if (filterOp === "eq" || filterOp === "neq") {
    if (Array.isArray(v)) return { ok: false, error: `Use "in" to match several values in ${column.label}.` };
    const r = strictValue(column, v);
    if (!r.ok) return r;
    return { ok: true, filter: { column: column.key, op: filterOp, value: r.value } };
  }

  // gt, gte, lt, lte
  if (column.type === "boolean") return { ok: false, error: `${column.label} is a yes/no column, so it can't be compared as bigger or smaller.` };
  if (Array.isArray(v) || v === null || v === undefined || (typeof v === "string" && v.trim() === "")) {
    return { ok: false, error: `Give a single value to compare ${column.label} with.` };
  }
  const r = strictValue(column, v);
  if (!r.ok) return r;
  return { ok: true, filter: { column: column.key, op: filterOp, value: r.value } };
}

/** Validate and normalise a Where (column keys resolved, values coerced to column types). */
export function validateWhere(raw: unknown, columns: Column[]): Check<{ where: Where }> | Failure {
  if (!isRecord(raw)) return { ok: false, error: "Say which rows this applies to." };
  const filtersRaw = raw.filters === undefined ? [] : raw.filters;
  if (!Array.isArray(filtersRaw)) return { ok: false, error: "The filters should be a list." };
  if (filtersRaw.length > MAX_FILTERS) return { ok: false, error: `Please use at most ${MAX_FILTERS} filters.` };
  const match = raw.match === undefined ? "all" : raw.match;
  if (match !== "all" && match !== "any") return { ok: false, error: 'Filters should match "all" or "any" conditions.' };

  const filters: Filter[] = [];
  for (const f of filtersRaw) {
    const r = validateFilter(f, columns);
    if (!r.ok) return r;
    filters.push(r.filter);
  }
  return { ok: true, where: { filters, match } };
}

const AGGREGATE_FNS: readonly AggregateFn[] = ["count", "sum", "avg", "min", "max"];

/** Validate a read-only query plan. */
export function validateQuery(plan: unknown, columns: Column[]): Check<{ plan: QueryPlan }> | Failure {
  if (!isRecord(plan)) return { ok: false, error: "That question couldn't be understood." };
  const w = validateWhere({ filters: plan.filters, match: plan.match }, columns);
  if (!w.ok) return w;
  const out: QueryPlan = { ...w.where };

  if (plan.sort !== undefined && plan.sort !== null) {
    if (!isRecord(plan.sort)) return { ok: false, error: "Sorting needs a column and a direction." };
    const col = resolveColumn(plan.sort.column, columns);
    if (!col) return unknownColumn(plan.sort.column, columns);
    const direction = plan.sort.direction === "desc" ? "desc" : plan.sort.direction === "asc" || plan.sort.direction === undefined ? "asc" : null;
    if (!direction) return { ok: false, error: 'Sort direction should be "asc" or "desc".' };
    out.sort = { column: col.key, direction };
  }

  if (plan.limit !== undefined && plan.limit !== null) {
    const limit = clampInt(plan.limit, 1, MAX_QUERY_LIMIT);
    if (limit === null) return { ok: false, error: "The row limit should be a number." };
    out.limit = limit;
  }

  if (plan.aggregate !== undefined && plan.aggregate !== null) {
    const a = plan.aggregate;
    if (!isRecord(a) || typeof a.fn !== "string" || !(AGGREGATE_FNS as readonly string[]).includes(a.fn)) {
      return { ok: false, error: `Calculations can be: ${AGGREGATE_FNS.join(", ")}.` };
    }
    const fn = a.fn as AggregateFn;
    let column: Column | undefined;
    if (a.column !== undefined && a.column !== null) {
      const col = resolveColumn(a.column, columns);
      if (!col) return unknownColumn(a.column, columns);
      column = col;
    }
    if (fn !== "count") {
      if (!column) return { ok: false, error: `Which column should I ${fn === "sum" ? "add up" : fn === "avg" ? "average" : fn === "min" ? "find the lowest value of" : "find the highest value of"}?` };
      if (column.type !== "number" && column.type !== "currency") {
        return { ok: false, error: `${column.label} isn't a number column, so I can't calculate a ${fn === "avg" ? "average" : fn} of it.` };
      }
    }
    let groupBy: string | undefined;
    if (a.groupBy !== undefined && a.groupBy !== null) {
      const g = resolveColumn(a.groupBy, columns);
      if (!g) return unknownColumn(a.groupBy, columns);
      groupBy = g.key;
    }
    let bucket: DateBucket | undefined;
    if (a.bucket !== undefined && a.bucket !== null) {
      if (a.bucket !== "month" && a.bucket !== "year") return { ok: false, error: 'The date bucket should be "month" or "year".' };
      const groupCol = groupBy ? columns.find((c) => c.key === groupBy) : undefined;
      if (!groupCol || groupCol.type !== "date") {
        return { ok: false, error: 'A "bucket" only works when "groupBy" is a date column.' };
      }
      bucket = a.bucket;
    }
    out.aggregate = {
      fn,
      ...(column ? { column: column.key } : {}),
      ...(groupBy ? { groupBy } : {}),
      ...(bucket ? { bucket } : {}),
    };
  }
  return { ok: true, plan: out };
}

/**
 * An update or delete must name the rows it touches. An empty filter list would hit every row, so it is
 * accepted only when the plan says `"all": true` on purpose (the model is told to do that only when the
 * user explicitly asked for all rows). The flag is kept on the validated plan so a second validation passes.
 */
function requireTarget(rawWhere: unknown, where: Where): Check<{ where: Where }> | Failure {
  if (where.filters.length > 0) return { ok: true, where };
  if (isRecord(rawWhere) && rawWhere.all === true) return { ok: true, where: { ...where, all: true } };
  return {
    ok: false,
    error: 'An update or delete needs at least one filter that says which rows it applies to. Only if the user explicitly asked for ALL rows, set "all": true inside "where".',
  };
}

/** Validate a write plan (update / insert / delete) and coerce all values to column types. */
export function validatePlan(plan: unknown, columns: Column[]): Check<{ plan: ActionPlan }> | Failure {
  if (!isRecord(plan)) return { ok: false, error: "That change couldn't be understood." };

  if (plan.kind === "update") {
    const checked = validateWhere(plan.where, columns);
    if (!checked.ok) return checked;
    const w = requireTarget(plan.where, checked.where);
    if (!w.ok) return w;
    if (!isRecord(plan.set) || Object.keys(plan.set).length === 0) {
      return { ok: false, error: "Say which columns to change and what to set them to." };
    }
    const set: RowData = {};
    for (const [ref, raw] of Object.entries(plan.set)) {
      const col = resolveColumn(ref, columns);
      if (!col) return unknownColumn(ref, columns);
      const r = strictValue(col, raw);
      if (!r.ok) return r;
      set[col.key] = r.value;
    }
    return { ok: true, plan: { kind: "update", where: w.where, set } };
  }

  if (plan.kind === "delete") {
    const checked = validateWhere(plan.where, columns);
    if (!checked.ok) return checked;
    const w = requireTarget(plan.where, checked.where);
    if (!w.ok) return w;
    return { ok: true, plan: { kind: "delete", where: w.where } };
  }

  if (plan.kind === "insert") {
    if (!Array.isArray(plan.rows) || plan.rows.length === 0) return { ok: false, error: "Add at least one row to insert." };
    if (plan.rows.length > MAX_INSERT_ROWS) {
      return { ok: false, error: `You can add up to ${MAX_INSERT_ROWS} rows at a time. Please split this into smaller batches.` };
    }
    const rows: RowData[] = [];
    for (let i = 0; i < plan.rows.length; i += 1) {
      const raw = plan.rows[i];
      if (!isRecord(raw)) return { ok: false, error: `Row ${i + 1} isn't valid.` };
      const row: RowData = Object.fromEntries(columns.map((c) => [c.key, null]));
      for (const [ref, v] of Object.entries(raw)) {
        const col = resolveColumn(ref, columns);
        if (!col) return unknownColumn(ref, columns);
        const r = strictValue(col, v);
        if (!r.ok) return { ok: false, error: `Row ${i + 1}: ${r.error}` };
        row[col.key] = r.value;
      }
      if (Object.values(row).every((v) => v === null)) return { ok: false, error: `Row ${i + 1} is empty.` };
      rows.push(row);
    }
    return { ok: true, plan: { kind: "insert", rows } };
  }

  if (plan.kind === "add_column") {
    const raw = isRecord(plan.column) ? plan.column : plan;
    const label = typeof raw.label === "string" ? raw.label.trim() : "";
    if (label.length < 1 || label.length > 80) return { ok: false, error: "A column needs a name of 1 to 80 characters." };
    if (columns.some((c) => c.label.trim().toLowerCase() === label.toLowerCase())) {
      return { ok: false, error: `There is already a column called "${label}".` };
    }
    const type = typeof raw.type === "string" ? raw.type : "text";
    if (!(COLUMN_TYPES as readonly string[]).includes(type)) {
      return { ok: false, error: `A column type should be one of: ${COLUMN_TYPES.join(", ")}.` };
    }
    const added: Column = { key: uniqueColumnKey(label, columns.map((c) => c.key)), label, type: type as ColumnType };
    if (added.type === "currency" && typeof raw.currency === "string" && /^[A-Za-z]{3}$/.test(raw.currency)) added.currency = raw.currency.toUpperCase();
    return { ok: true, plan: { kind: "add_column", column: added } };
  }

  if (plan.kind === "delete_column") {
    const col = resolveColumn(typeof plan.column === "string" ? plan.column : (isRecord(plan.column) ? plan.column.key : undefined), columns);
    if (!col) return unknownColumn(String(plan.column ?? ""), columns);
    if (columns.length <= 1) return { ok: false, error: "A spreadsheet needs at least one column, so the last one can't be deleted." };
    return { ok: true, plan: { kind: "delete_column", column: col.key } };
  }

  if (plan.kind === "rename_column") {
    const col = resolveColumn(plan.column, columns);
    if (!col) return unknownColumn(plan.column, columns);
    const label = typeof plan.label === "string" ? plan.label.trim() : typeof plan.new_label === "string" ? plan.new_label.trim() : "";
    if (label.length < 1 || label.length > 80) return { ok: false, error: "A column needs a name of 1 to 80 characters." };
    if (label === col.label) return { ok: false, error: `The column is already called "${label}".` };
    if (columns.some((c) => c.key !== col.key && c.label.trim().toLowerCase() === label.toLowerCase())) {
      return { ok: false, error: `There is already a column called "${label}".` };
    }
    return { ok: true, plan: { kind: "rename_column", column: col.key, label } };
  }

  return { ok: false, error: 'A change should be "update", "insert", "delete", "add_column", "delete_column" or "rename_column".' };
}

// ---------------------------------------------------------------------------
// Plain-language descriptions
// ---------------------------------------------------------------------------

export function describeValue(value: CellValue | undefined): string {
  if (value === null || value === undefined || value === "") return "empty";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") return value.toLocaleString("en-US", { maximumFractionDigits: 6 });
  return `"${value}"`;
}

const OP_TEXT: Record<FilterOp, string> = {
  eq: "is",
  neq: "is not",
  contains: "contains",
  not_contains: "doesn't contain",
  gt: "is more than",
  gte: "is at least",
  lt: "is less than",
  lte: "is at most",
  is_empty: "is empty",
  not_empty: "is not empty",
  in: "is one of",
};

/** e.g. `Status is "Unpaid" and Amount is more than 500`. */
export function describeWhere(where: Where, columns: Column[]): string {
  if (where.filters.length === 0) return "all rows";
  const parts = where.filters.map((f) => {
    if (f.column === ROW_ID_COLUMN) {
      const n = Array.isArray(f.value) ? f.value.length : 1;
      return `${n} selected ${n === 1 ? "row" : "rows"}`;
    }
    const label = columns.find((c) => c.key === f.column)?.label ?? f.column;
    if (f.op === "is_empty" || f.op === "not_empty") return `${label} ${OP_TEXT[f.op]}`;
    const v = Array.isArray(f.value) ? f.value.map(describeValue).join(", ") : describeValue(f.value);
    return `${label} ${OP_TEXT[f.op]} ${v}`;
  });
  return parts.join(where.match === "any" ? " or " : " and ");
}

/** A one-line summary of a write, e.g. `Update 12 rows: set Status to "Overdue"`. */
export function describeAction(plan: ActionPlan, affected: number, columns: Column[]): string {
  const label = (key: string) => columns.find((c) => c.key === key)?.label ?? key;
  if (plan.kind === "add_column") return `Add a ${plan.column.type} column called "${plan.column.label}"`;
  if (plan.kind === "delete_column") return `Delete the "${label(plan.column)}" column`;
  if (plan.kind === "rename_column") return `Rename the "${label(plan.column)}" column to "${plan.label}"`;
  if (plan.kind === "update") {
    const sets = Object.entries(plan.set).map(([k, v]) => `${label(k)} to ${describeValue(v)}`);
    return `Update ${plural(affected, "row")}: set ${sets.join(" and ")}`;
  }
  if (plan.kind === "delete") return `Delete ${plural(affected, "row")}`;
  return `Add ${affected.toLocaleString("en-US")} new ${affected === 1 ? "row" : "rows"}`;
}

// ---------------------------------------------------------------------------
// Comparing two sheets (a column of this sheet against a column of another)
// ---------------------------------------------------------------------------

/** The part of another sheet the model may refer to. Always the user's own, and only the ones they picked. */
export type CompareSheet = { id: string; name: string; columns: Column[] };

const PLAIN_NUMBER = /^[+-]?\d+(?:\.\d+)?$/;
const GROUPED_NUMBER = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;
/** Longer digit strings (card numbers, long ids) lose digits as a JS number, so they stay text. */
const MAX_NUMERIC_KEY_DIGITS = 15;

function numericKey(n: number): string {
  return Object.is(n, -0) ? "0" : String(n);
}

/**
 * The text two cells are matched on, or null when the cell is empty.
 * Trimmed, case-insensitive, whitespace collapsed; a number and a text that
 * reads as the same number ("00123", "1,200", 1200) match each other, because
 * one sheet often stores an id as a number and the other as text.
 */
export function normalizeKey(value: CellValue | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return Number.isFinite(value) ? numericKey(value) : null;
  const text = value.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (text === "") return null;
  const digits = text.replace(/[^\d]/g, "").length;
  if (digits <= MAX_NUMERIC_KEY_DIGITS && (PLAIN_NUMBER.test(text) || GROUPED_NUMBER.test(text))) {
    const n = Number(text.replace(/,/g, ""));
    if (Number.isFinite(n)) return numericKey(n);
  }
  return text.toLowerCase();
}

/** Validate a compare plan against this sheet and the sheets the user selected. */
export function validateCompare(
  plan: unknown,
  columns: Column[],
  others: readonly CompareSheet[],
): Check<{ plan: ComparePlan; other: CompareSheet }> | Failure {
  if (!isRecord(plan)) return { ok: false, error: "That comparison couldn't be understood." };
  if (others.length === 0) {
    return { ok: false, error: "No other sheet is selected, so there is nothing to compare with. Answer that the user can pick one under \"Also use another sheet\"." };
  }
  const sheetList = others.map((s) => `"${s.name.slice(0, 60)}" (id ${s.id})`).join(", ");

  const mode = plan.mode;
  if (typeof mode !== "string" || !(COMPARE_MODES as readonly string[]).includes(mode)) {
    return { ok: false, error: `A comparison "mode" should be one of: ${COMPARE_MODES.join(", ")}.` };
  }

  const column = resolveColumn(plan.column, columns);
  if (!column) return unknownColumn(plan.column, columns);

  const otherRef = plan.other;
  if (!isRecord(otherRef)) return { ok: false, error: `Say which sheet to compare with, using {"datasetId":"<id>","column":"<key>"}. The sheets are: ${sheetList}.` };
  const ref = otherRef.datasetId ?? otherRef.dataset ?? otherRef.id ?? otherRef.name;
  const refText = typeof ref === "string" ? ref.trim() : "";
  const sheet =
    others.find((s) => s.id === refText.toLowerCase()) ??
    others.find((s) => s.name.trim().toLowerCase() === refText.toLowerCase());
  if (!sheet) return { ok: false, error: `That sheet isn't available to compare with. The sheets are: ${sheetList}.` };

  const otherColumn = resolveColumn(otherRef.column, sheet.columns);
  if (!otherColumn) {
    const shown = typeof otherRef.column === "string" ? `"${otherRef.column.slice(0, 60)}"` : "that";
    return { ok: false, error: `There's no column called ${shown} in ${sheet.name.slice(0, 60)}. Its columns are: ${columnList(sheet.columns)}.` };
  }

  const out: ComparePlan = {
    kind: "compare",
    mode: mode as CompareMode,
    column: column.key,
    other: { datasetId: sheet.id, column: otherColumn.key },
  };
  if (plan.where !== undefined && plan.where !== null) {
    const w = validateWhere(plan.where, columns);
    if (!w.ok) return w;
    if (w.where.filters.length > 0) out.where = w.where;
  }
  return { ok: true, plan: out, other: sheet };
}

function clip(text: string, max = 60): string {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Match the keys of this sheet against another sheet's, deterministically. */
export function runCompare(
  rows: DataRow[],
  columns: Column[],
  otherRows: DataRow[],
  other: CompareSheet,
  plan: ComparePlan,
  thisName: string,
): QueryResult {
  const column = columns.find((c) => c.key === plan.column);
  const otherColumn = other.columns.find((c) => c.key === plan.other.column);
  const here = clip(thisName);
  const there = clip(other.name);
  const via = `${clip(column?.label ?? plan.column, 40)} against ${clip(otherColumn?.label ?? plan.other.column, 40)}`;

  const scope = plan.where ? filterRows(rows, plan.where, columns) : rows;

  if (plan.mode === "only_in_other") {
    const mine = new Set<string>();
    for (const r of scope) {
      const key = normalizeKey(r.data[plan.column]);
      if (key !== null) mine.add(key);
    }
    const seen = new Set<string>();
    const values: string[] = [];
    let missing = 0;
    let emptyKeys = 0;
    for (const r of otherRows) {
      const cell = r.data[plan.other.column];
      const key = normalizeKey(cell);
      if (key === null) {
        emptyKeys += 1;
        continue;
      }
      if (seen.has(key)) continue;
      seen.add(key);
      if (!mine.has(key)) {
        missing += 1;
        if (values.length < MAX_COMPARE_VALUES) values.push(String(cell).trim());
      }
    }
    const subject = `${missing.toLocaleString("en-US")} of ${plural(seen.size, "distinct value", "distinct values")} in ${there}`;
    const label =
      missing === 0
        ? `Every distinct value in ${there} (${seen.size.toLocaleString("en-US")}) also appears in ${here} (${via}).`
        : `${subject} ${missing === 1 ? "doesn't" : "don't"} appear in ${here} (${via}).`;
    return { kind: "compare", mode: plan.mode, label, total: missing, considered: seen.size, emptyKeys, rows: [], columns, values };
  }

  const theirs = new Set<string>();
  for (const r of otherRows) {
    const key = normalizeKey(r.data[plan.other.column]);
    if (key !== null) theirs.add(key);
  }
  const wantMatch = plan.mode === "in_both";
  const hits: DataRow[] = [];
  let considered = 0;
  let emptyKeys = 0;
  for (const r of scope) {
    const key = normalizeKey(r.data[plan.column]);
    if (key === null) {
      emptyKeys += 1;
      continue;
    }
    considered += 1;
    if (theirs.has(key) === wantMatch) hits.push(r);
  }

  const total = hits.length;
  const of = `${total.toLocaleString("en-US")} of ${considered.toLocaleString("en-US")} ${considered === 1 ? "row" : "rows"} in ${here}`;
  let label: string;
  if (considered === 0) label = `There are no rows with a ${clip(column?.label ?? plan.column, 40)} to compare in ${here}.`;
  else if (plan.mode === "missing_in_other") {
    label =
      total === 0
        ? `All ${considered.toLocaleString("en-US")} ${considered === 1 ? "row" : "rows"} in ${here} have a match in ${there} (${via}).`
        : `${of} ${total === 1 ? "has" : "have"} no match in ${there} (${via}).`;
  } else {
    label =
      total === 0
        ? `None of the ${considered.toLocaleString("en-US")} ${considered === 1 ? "row" : "rows"} in ${here} appear in ${there} (${via}).`
        : `${of} ${total === 1 ? "also appears" : "also appear"} in ${there} (${via}).`;
  }
  if (emptyKeys > 0) label += ` ${plural(emptyKeys, "row", "rows")} with an empty value ${emptyKeys === 1 ? "was" : "were"} skipped.`;

  return {
    kind: "compare",
    mode: plan.mode,
    label,
    total,
    considered,
    emptyKeys,
    rows: hits.slice(0, MAX_QUERY_LIMIT),
    columns,
    values: [],
  };
}

// ---------------------------------------------------------------------------
// Copying rows from another sheet (turned into a normal insert before the preview)
// ---------------------------------------------------------------------------

/** Validate a copy plan against this sheet and the sheets the user selected. */
export function validateCopy(
  plan: unknown,
  columns: Column[],
  others: readonly CompareSheet[],
): Check<{ plan: CopyRowsPlan; other: CompareSheet }> | Failure {
  if (!isRecord(plan)) return { ok: false, error: "That copy couldn't be understood." };
  if (others.length === 0) {
    return { ok: false, error: 'No other sheet is selected, so there is nothing to copy from. Use an "answer" that tells the user to pick one under "Also use another sheet".' };
  }
  const sheetList = others.map((s) => `"${s.name.slice(0, 60)}" (id ${s.id})`).join(", ");

  const fromRef = isRecord(plan.from) ? plan.from : {};
  const ref = fromRef.datasetId ?? fromRef.dataset ?? fromRef.id ?? fromRef.name;
  const refText = typeof ref === "string" ? ref.trim() : "";
  const sheet =
    others.find((s) => s.id === refText.toLowerCase()) ?? others.find((s) => s.name.trim().toLowerCase() === refText.toLowerCase());
  if (!sheet) {
    return { ok: false, error: `Say which sheet to copy from, using {"from":{"datasetId":"<id>"}}. The sheets are: ${sheetList}.` };
  }

  if (!Array.isArray(plan.mapping) || plan.mapping.length === 0) {
    return { ok: false, error: `"mapping" must list which column of ${sheet.name.slice(0, 60)} goes into which column of this table.` };
  }
  const mapping: CopyRowsPlan["mapping"] = [];
  const usedTargets = new Set<string>();
  for (const item of plan.mapping) {
    if (!isRecord(item)) return { ok: false, error: 'Each mapping needs {"from":"<key in the other sheet>","to":"<key in this table>"}.' };
    const source = resolveColumn(item.from, sheet.columns);
    if (!source) {
      const shown = typeof item.from === "string" ? `"${item.from.slice(0, 60)}"` : "that";
      return { ok: false, error: `There's no column called ${shown} in ${sheet.name.slice(0, 60)}. Its columns are: ${columnList(sheet.columns)}.` };
    }
    const target = resolveColumn(item.to, columns);
    if (!target) return unknownColumn(item.to, columns);
    if (usedTargets.has(target.key)) return { ok: false, error: `${target.label} is used twice. Each column of this table can receive only one column.` };
    usedTargets.add(target.key);
    mapping.push({ from: source.key, to: target.key });
  }

  const out: CopyRowsPlan = { kind: "copy_rows", from: { datasetId: sheet.id }, mapping };
  if (plan.where !== undefined && plan.where !== null) {
    const w = validateWhere(plan.where, sheet.columns);
    if (!w.ok) return w;
    if (w.where.filters.length > 0) out.where = w.where;
  }
  return { ok: true, plan: out, other: sheet };
}

export type CopyRowsOutcome = {
  rows: RowData[];
  /** Rows of the other sheet that matched (before the per-message cap). */
  matched: number;
  /** Columns of the other sheet that were not copied anywhere. */
  leftOut: Column[];
  /** Values that could not be stored in the column they were mapped to; those cells stay empty. */
  unconvertible: number;
};

/**
 * Read the rows to add from the real rows of the other sheet. Values are converted to the type of the
 * column they land in; the model never writes a cell. At most MAX_INSERT_ROWS rows are taken.
 */
export function buildCopiedRows(sourceRows: DataRow[], source: CompareSheet, columns: Column[], plan: CopyRowsPlan): CopyRowsOutcome {
  const matchedRows = plan.where ? filterRows(sourceRows, plan.where, source.columns) : sourceRows;
  const mapped = new Set(plan.mapping.map((m) => m.from));
  let unconvertible = 0;
  const rows: RowData[] = [];

  for (const src of matchedRows) {
    if (rows.length >= MAX_INSERT_ROWS) break;
    const row: RowData = Object.fromEntries(columns.map((c) => [c.key, null]));
    for (const m of plan.mapping) {
      const target = columns.find((c) => c.key === m.to);
      if (!target) continue;
      const raw = src.data[m.from];
      if (isEmptyCell(raw ?? null)) continue;
      const parsed = parseValue(raw, target.type);
      if (parsed.ok) row[target.key] = parsed.value;
      else unconvertible += 1;
    }
    if (Object.values(row).every((v) => v === null)) continue;
    rows.push(row);
  }

  return {
    rows,
    matched: matchedRows.length,
    leftOut: source.columns.filter((c) => !mapped.has(c.key)),
    unconvertible,
  };
}
