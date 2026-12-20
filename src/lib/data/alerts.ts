import { describeWhere, runQuery, validateQuery } from "./engine";
import type { AggregateFn, CellValue, Column, DataRow, FilterOp, QueryPlan, QueryResult } from "./types";

/**
 * Alerts: a number worth watching on one spreadsheet, and the level that should raise a flag.
 * The number is counted by the same engine as every other answer (never by the model), from the live rows.
 */

/** Alerts a person may keep on one sheet. */
export const MAX_ALERTS = 10;

export const ALERT_OPS = ["gt", "gte", "lt", "lte", "eq"] as const;
export type AlertOp = (typeof ALERT_OPS)[number];

export const ALERT_OP_LABELS: Record<AlertOp, string> = {
  gt: "is above",
  gte: "is at least",
  lt: "is below",
  lte: "is at most",
  eq: "is exactly",
};

export const ALERT_METRICS: readonly { fn: AggregateFn; label: string; needsColumn: boolean }[] = [
  { fn: "count", label: "Number of rows", needsColumn: false },
  { fn: "sum", label: "Total of", needsColumn: true },
  { fn: "avg", label: "Average of", needsColumn: true },
  { fn: "min", label: "Lowest", needsColumn: true },
  { fn: "max", label: "Highest", needsColumn: true },
];

/** The filters a person can pick when watching a subset of rows. */
export const ALERT_FILTER_OPS: readonly { op: FilterOp; label: string; needsValue: boolean }[] = [
  { op: "eq", label: "is", needsValue: true },
  { op: "neq", label: "is not", needsValue: true },
  { op: "contains", label: "contains", needsValue: true },
  { op: "gt", label: "is more than", needsValue: true },
  { op: "lt", label: "is less than", needsValue: true },
  { op: "is_empty", label: "is empty", needsValue: false },
  { op: "not_empty", label: "is not empty", needsValue: false },
];

export function isNumericColumn(column: Column): boolean {
  return column.type === "number" || column.type === "currency";
}

/** The watched number out of a result: a measured value, or how many rows matched. */
export function alertValue(result: QueryResult): number | null {
  if (result.kind === "value") return result.value;
  if (result.kind === "rows") return result.total;
  return null;
}

export function isTriggered(value: number | null, op: AlertOp, threshold: number): boolean {
  if (value === null || !Number.isFinite(value)) return false;
  switch (op) {
    case "gt":
      return value > threshold;
    case "gte":
      return value >= threshold;
    case "lt":
      return value < threshold;
    case "lte":
      return value <= threshold;
    case "eq":
      return value === threshold;
  }
}

/** "is above 100" */
export function conditionText(op: AlertOp, threshold: number): string {
  return `${ALERT_OP_LABELS[op]} ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format(threshold)}`;
}

/** Count the watched number for an alert. A plan that no longer fits the columns gives null, so it never trips by accident. */
export function evaluateAlert(rows: DataRow[], columns: Column[], plan: unknown): number | null {
  const checked = validateQuery(plan, columns);
  if (!checked.ok) return null;
  return alertValue(runQuery(rows, columns, checked.plan));
}

export type AlertDraft = {
  fn: AggregateFn;
  /** The measured column (not for "number of rows"). */
  column?: string;
  filter?: { column: string; op: FilterOp; value?: string };
};

function filterValue(column: Column, raw: string): CellValue {
  const text = raw.trim();
  if (isNumericColumn(column)) return Number(text);
  if (column.type === "boolean") return ["yes", "true", "1"].includes(text.toLowerCase());
  return text;
}

/** Turn what the person picked into a query plan, or say what is missing. */
export function buildAlertPlan(draft: AlertDraft, columns: Column[]): { ok: true; plan: QueryPlan } | { ok: false; error: string } {
  const metric = ALERT_METRICS.find((m) => m.fn === draft.fn);
  if (!metric) return { ok: false, error: "Pick what to watch." };
  const aggregate: NonNullable<QueryPlan["aggregate"]> = { fn: draft.fn };
  if (metric.needsColumn) {
    const column = columns.find((c) => c.key === draft.column);
    if (!column || !isNumericColumn(column)) return { ok: false, error: "Pick a column of numbers to measure." };
    aggregate.column = column.key;
  }
  const filters: QueryPlan["filters"] = [];
  if (draft.filter) {
    const column = columns.find((c) => c.key === draft.filter?.column);
    const op = ALERT_FILTER_OPS.find((o) => o.op === draft.filter?.op);
    if (!column || !op) return { ok: false, error: "Pick a column and a condition for the rows to watch." };
    if (op.needsValue) {
      const raw = draft.filter.value ?? "";
      if (raw.trim() === "") return { ok: false, error: "Type the value the rows should match." };
      const value = filterValue(column, raw);
      if (typeof value === "number" && !Number.isFinite(value)) return { ok: false, error: `${column.label} needs a number.` };
      filters.push({ column: column.key, op: op.op, value });
    } else {
      filters.push({ column: column.key, op: op.op });
    }
  }
  return { ok: true, plan: { filters, match: "all", aggregate } };
}

/** A readable default name: "Total of Amount where Status is Unpaid". */
export function defaultAlertName(plan: QueryPlan, columns: Column[]): string {
  const fn = plan.aggregate?.fn ?? "count";
  const column = columns.find((c) => c.key === plan.aggregate?.column);
  const head = fn === "count" ? "Rows" : `${ALERT_METRICS.find((m) => m.fn === fn)?.label ?? fn} ${column?.label ?? ""}`.trim();
  const scope = plan.filters.length > 0 ? ` where ${describeWhere(plan, columns)}` : "";
  return `${head}${scope}`.slice(0, 120);
}
