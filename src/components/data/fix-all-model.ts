import { MAX_PLANS } from "@/lib/data/apply-many";
import type { ActionPlan, HealthIssue, HealthReport } from "@/lib/data/types";
import { pluralize } from "./format";
import { groupIssues } from "./health-model";

/** One fix in the combined confirmation. */
export type FixItem = {
  issueId: string;
  /** What the fix does, e.g. "Remove 3 duplicate rows (keep the first)". */
  label: string;
  /** The problem it solves. */
  message: string;
  /** Rows the fix touches (the issue's rows). */
  rows: number;
  /** Removes rows rather than editing them: shown with extra care. */
  removes: boolean;
  plan: ActionPlan;
};

export type FixAllSet = {
  /** At most MAX_PLANS fixes, in the order they are applied. */
  items: FixItem[];
  /** Fixable issues still open, before the cap. */
  available: number;
  truncated: boolean;
};

function toItem(issue: HealthIssue & { fix: ActionPlan }): FixItem {
  return {
    issueId: issue.id,
    label: issue.fixLabel ?? "Fix",
    message: issue.message,
    rows: issue.rowIds.length,
    removes: issue.fix.kind === "delete",
    plan: issue.fix,
  };
}

/**
 * The fixes "Fix all" would apply: every open issue that has a one-click fix,
 * duplicates first (so later fixes see fewer rows), capped at what the server accepts.
 */
export function collectFixes(report: HealthReport | null, fixedIds: ReadonlySet<string>): FixAllSet {
  if (!report) return { items: [], available: 0, truncated: false };
  const open = report.issues.filter((issue) => !fixedIds.has(issue.id));
  const fixable = groupIssues(open)
    .flatMap((group) => group.issues)
    .filter((issue): issue is HealthIssue & { fix: ActionPlan } => issue.fix !== null)
    .map(toItem);
  return { items: fixable.slice(0, MAX_PLANS), available: fixable.length, truncated: fixable.length > MAX_PLANS };
}

/** Label for the main button: "Fix all 5 issues", or an honest "Fix the first 20 issues". */
export function fixAllLabel(set: FixAllSet): string {
  return set.truncated ? `Fix the first ${set.items.length} issues` : `Fix all ${pluralize(set.items.length, "issue")}`;
}

/** The headline count in the dialog: rows touched across all fixes (a row in two fixes counts twice). */
export function totalRows(items: readonly FixItem[]): number {
  return items.reduce((sum, item) => sum + item.rows, 0);
}

type ApplyManyBody = {
  changeIds?: unknown;
  applied?: unknown;
  skipped?: unknown;
  failure?: { index?: unknown; message?: unknown } | null;
  summary?: unknown;
};

export type FixAllOutcome = {
  /** Issues that were handled (applied, or nothing left to do): mark them fixed. */
  issueIds: string[];
  changeIds: string[];
  summary: string;
  /** True when the run stopped early. */
  stopped: boolean;
};

/** Read the server's reply (200 or 422) into what the UI needs. */
export function readApplyManyBody(items: readonly FixItem[], body: unknown): FixAllOutcome | null {
  if (typeof body !== "object" || body === null) return null;
  const record = body as ApplyManyBody;
  if (!Array.isArray(record.changeIds) || typeof record.summary !== "string") return null;
  const changeIds = record.changeIds.filter((id): id is string => typeof id === "string");
  const failureIndex = typeof record.failure?.index === "number" ? record.failure.index : null;
  const handled = failureIndex === null ? items : items.slice(0, Math.max(0, failureIndex));
  return {
    issueIds: handled.map((item) => item.issueId),
    changeIds,
    summary: record.summary,
    stopped: failureIndex !== null,
  };
}
