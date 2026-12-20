/**
 * Shared data contract for datasets (uploaded spreadsheets), their rows, the
 * query/action plans the AI and the UI produce, and the change log.
 * Single source of truth for the data engine, the manage UI and the copilot.
 */

// ---------------------------------------------------------------------------
// Columns and rows
// ---------------------------------------------------------------------------

export const COLUMN_TYPES = ["text", "number", "currency", "date", "boolean", "email", "phone", "url"] as const;
export type ColumnType = (typeof COLUMN_TYPES)[number];

export type Column = {
  /** Stable machine key (snake_case, unique in the dataset). Rows are keyed by it. */
  key: string;
  /** Human label shown in the UI (usually the original header). */
  label: string;
  type: ColumnType;
  /**
   * ISO 4217 code ("PKR", "USD") for `currency` columns, detected from the
   * header or the symbols in the cells. Absent when unknown: values are then
   * shown as plain amounts rather than guessing a symbol.
   */
  currency?: string;
};

/** Cell values are JSON primitives. Dates are ISO `YYYY-MM-DD` strings; currency/number are numbers. */
export type CellValue = string | number | boolean | null;
export type RowData = Record<string, CellValue>;

export type DataRow = {
  id: string;
  /** Display order (original sheet order for imports). */
  position: number;
  data: RowData;
  updatedAt: string;
};

/** One tab of a workbook that was imported with several sheets (see `workbook_id`). */
export type WorkbookTab = {
  id: string;
  slug: string;
  /** The tab's own name ("Orders"); falls back to the spreadsheet's name. */
  label: string;
  rowCount: number;
};

export type DatasetSummary = {
  id: string;
  /** Readable URL name, unique per owner: /dashboard/data/<slug>. */
  slug: string;
  name: string;
  sourceFilename: string | null;
  /** Set when this spreadsheet is a tab of a workbook (see `workbook_id`); only filled in on the My data page.
   * Tabs of one workbook share the id. */
  workbook?: { id: string; tabName: string; position: number };
  columns: Column[];
  rowCount: number;
  createdAt: string;
  updatedAt: string;
};

// ---------------------------------------------------------------------------
// Queries (read-only), produced by the UI filters or by the AI
// ---------------------------------------------------------------------------

export const FILTER_OPS = [
  "eq",
  "neq",
  "contains",
  "not_contains",
  "gt",
  "gte",
  "lt",
  "lte",
  "is_empty",
  "not_empty",
  "in",
] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

export type Filter = {
  column: string;
  op: FilterOp;
  /** Omitted for is_empty / not_empty; an array for `in`. Dates compare as ISO strings. */
  value?: CellValue | CellValue[];
};

export type Where = {
  filters: Filter[];
  match: "all" | "any";
  /** Only on an update or delete that deliberately targets every row (no filters). Never set by default. */
  all?: true;
};

export type AggregateFn = "count" | "sum" | "avg" | "min" | "max";

export type QueryPlan = Where & {
  sort?: { column: string; direction: "asc" | "desc" };
  limit?: number;
  /** `bucket` groups a date `groupBy` column by month or year instead of by exact date. */
  aggregate?: { fn: AggregateFn; column?: string; groupBy?: string; bucket?: DateBucket };
};

export type DateBucket = "month" | "year";

export const COMPARE_MODES = ["missing_in_other", "in_both", "only_in_other"] as const;
export type CompareMode = (typeof COMPARE_MODES)[number];

/**
 * Match one column of this sheet against one column of another sheet of the
 * same owner. `where` narrows the rows of THIS sheet first (optional).
 */
export type ComparePlan = {
  kind: "compare";
  mode: CompareMode;
  column: string;
  other: { datasetId: string; column: string };
  where?: Where;
};

/** The filters an answer was worked out from, so the same rows can be shown in the table. Absent when every row was used. */
export type ResultWhere = { filters: Filter[]; match: Where["match"] };

/** What a chart or table needs to know about the column behind a result. */
export type ResultColumn = { label: string; type: ColumnType; currency?: string };

/** Result of running a QueryPlan. Numbers are computed by code, never by the model. */
export type QueryResult =
  | {
      kind: "rows";
      total: number;
      rows: DataRow[];
      columns: Column[];
      /** How the rows were ordered (absent in results saved before charts existed). */
      sort?: { column: string; direction: "asc" | "desc" };
      /** The filters in plain words ("Status is Unpaid and Amount is over 500"); absent when every row was considered. */
      scope?: string;
      /** The same filters as data, for "show these rows in the table". */
      where?: ResultWhere;
      /** Rows in the table when the question was asked (absent in results saved earlier). */
      outOf?: number;
    }
  | {
      kind: "value";
      label: string;
      value: number | null;
      /** Matching rows left out of a sum, average, lowest or highest because their value isn't a number. */
      skipped?: number;
      /** The measured column, so the number can be shown as money (absent for a plain row count). */
      valueColumn?: ResultColumn;
      /** Rows that matched the filters, and rows in the table (both absent in results saved earlier). */
      matched?: number;
      outOf?: number;
      /** The filters used, for "show these rows in the table". */
      where?: ResultWhere;
    }
  | {
      kind: "groups";
      label: string;
      groups: { key: CellValue; value: number }[];
      /** The grouped column and the measured column, so a chart can format them (optional for old results). */
      groupColumn?: ResultColumn & { bucket?: DateBucket };
      valueColumn?: ResultColumn;
      /** Only count and sum can be added together into an "Other" bar. */
      fn?: AggregateFn;
      /** The question this chart answers (filters and grouping), so it can be pinned to the sheet. */
      plan?: QueryPlan;
      /** Matching rows left out because their value isn't a number (see the "value" result). */
      skipped?: number;
      /** Rows that matched the filters, and rows in the table (absent in results saved earlier). */
      matched?: number;
      outOf?: number;
      /** The filters used, for "show these rows in the table". */
      where?: ResultWhere;
    }
  | {
      kind: "compare";
      mode: CompareMode;
      /** Plain sentence with the computed numbers, e.g. "12 of 88 rows in Customers have no match in Invoices". */
      label: string;
      /** Rows (or, for only_in_other, distinct values) that matched the mode. */
      total: number;
      /** Rows of this sheet that had a value to compare (after the optional filters). */
      considered: number;
      emptyKeys: number;
      rows: DataRow[];
      columns: Column[];
      /** For only_in_other: a sample of the distinct values found only in the other sheet. */
      values: string[];
    };

// ---------------------------------------------------------------------------
// Actions (writes), always previewed and confirmed before they are applied
// ---------------------------------------------------------------------------

/** Changes to the rows of a sheet. */
export type RowActionPlan =
  | { kind: "update"; where: Where; set: RowData }
  | { kind: "insert"; rows: RowData[] }
  | { kind: "delete"; where: Where };

/**
 * Changes to the shape of a sheet. Deleting a column only hides it: the values stay stored with each
 * row, so Undo (or adding a column back with the same key) brings them back.
 */
export type SchemaActionPlan =
  | { kind: "add_column"; column: Column }
  | { kind: "delete_column"; column: string }
  /** Only the label changes; the key stays, so no row values are touched and Undo restores the old name. */
  | { kind: "rename_column"; column: string; label: string };

export type ActionPlan = RowActionPlan | SchemaActionPlan;

export function isSchemaPlan(plan: ActionPlan): plan is SchemaActionPlan {
  return plan.kind === "add_column" || plan.kind === "delete_column" || plan.kind === "rename_column";
}

/**
 * "Copy rows from another sheet into this one". Only the assistant route sees it: it is turned into an
 * ordinary `insert` plan (read from the real rows by code, never typed out by the model) before the preview.
 */
export type CopyRowsPlan = {
  kind: "copy_rows";
  from: { datasetId: string };
  /** Source column key -> column key of this sheet. */
  mapping: { from: string; to: string }[];
  /** Narrows the rows of the other sheet (optional). */
  where?: Where;
};

export type RowChange = {
  rowId: string | null; // null for rows that will be inserted
  before: RowData | null; // null for inserts
  after: RowData | null; // null for deletes
};

export type ActionPreview = {
  plan: ActionPlan;
  /** Plain-language description, e.g. "Mark 12 customers as Overdue". */
  summary: string;
  affected: number;
  /** Identifies exactly what this preview shows. Sent back on confirm so a change made in between is caught. */
  fingerprint?: string;
  /** First N changes for display (N = PREVIEW_LIMIT). */
  changes: RowChange[];
  truncated: boolean;
};

export const PREVIEW_LIMIT = 50;

// ---------------------------------------------------------------------------
// Change log (audit trail + undo)
// ---------------------------------------------------------------------------

export type ChangeActor = "user" | "assistant" | "system";
export type ChangeKind = "import" | "insert" | "update" | "delete" | "undo";

export type ChangeRecord = {
  id: string;
  actor: ChangeActor;
  kind: ChangeKind;
  summary: string;
  affected: number;
  createdAt: string;
  undoneAt: string | null;
};

// ---------------------------------------------------------------------------
// Data health check
// ---------------------------------------------------------------------------

export type HealthIssueKind = "duplicate" | "missing" | "format" | "outlier" | "whitespace";

export type HealthIssue = {
  id: string;
  kind: HealthIssueKind;
  severity: "high" | "medium" | "low";
  column: string | null;
  rowIds: string[];
  /** Plain-language explanation for non-technical users. */
  message: string;
  /** Optional one-click fix; applying it goes through preview + confirm like any action. */
  fix: ActionPlan | null;
  fixLabel: string | null;
};

export type HealthReport = {
  datasetId: string;
  checkedAt: string;
  rowCount: number;
  score: number; // 0–100, higher is healthier
  issues: HealthIssue[];
};

/** Rows per page in the table (shared so the server can pre-load exactly the first page). */
export const TABLE_PAGE_SIZE = 100;

// ---------------------------------------------------------------------------
// Cross-component browser events (copilot ⇄ manage screen)
// ---------------------------------------------------------------------------

/** Dispatched on window after any write (UI edit, AI action, undo) so open views refetch. */
export const DATASET_CHANGED_EVENT = "dataset:changed";
export type DatasetChangedDetail = {
  datasetId: string;
  /**
   * "cells": only values inside rows changed, and the sender already updated its own table.
   * Listeners can skip refetching rows and the dataset summary. Omitted means "refetch everything".
   */
  scope?: "cells";
};

/** Dispatched on window to show a set of filters on the open table ("show these rows" under an answer). */
export const TABLE_FILTER_EVENT = "table:filter";
export type TableFilterDetail = { datasetId: string; where: ResultWhere };

/** Dispatched on window to open the floating copilot, optionally with a prefilled prompt. */
export const COPILOT_OPEN_EVENT = "copilot:open";
export type CopilotOpenDetail = { prompt?: string };
