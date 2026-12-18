/**
 * Turns a deterministic HealthReport into the small, anonymised summary the
 * public health check returns. Pure. The summary never contains whole rows:
 * only counts, row numbers and a handful of masked example cells.
 */
import type { CellValue, Column, ColumnType, DataRow, HealthIssue, HealthIssueKind, HealthReport } from "@/lib/data/types";

export const MAX_ISSUES_PER_CATEGORY = 3;
export const MAX_EXAMPLES_PER_ISSUE = 3;
/** Hard cap across the whole response: never echo more than a handful of values. */
export const MAX_EXAMPLES_TOTAL = 12;
const MAX_ROW_NUMBERS = 5;
const MAX_TEXT_LENGTH = 24;
const MAX_LABEL_LENGTH = 40;

export type PublicIssue = {
  title: string;
  /** Column label, or null for whole-row issues such as exact duplicates. */
  column: string | null;
  severity: HealthIssue["severity"];
  rowCount: number;
  /** 1-based positions among the data rows (the header is not counted). */
  rowNumbers: number[];
  examples: string[];
  /** True when the full product can fix this in one click. */
  fixable: boolean;
};

export type PublicCategory = {
  kind: HealthIssueKind;
  label: string;
  issueCount: number;
  /** Distinct rows affected by any issue in this category. */
  rowCount: number;
  issues: PublicIssue[];
  /** Issues in this category that are counted but not listed. */
  moreIssues: number;
};

export type PublicHealthResult = {
  score: number;
  issueCount: number;
  fixableCount: number;
  rowsChecked: number;
  /** Rows in the file when known (exact for .xlsx), else null. */
  rowsInFile: number | null;
  truncated: boolean;
  maxRows: number;
  columnCount: number;
  categories: PublicCategory[];
};

const CATEGORY_ORDER: readonly HealthIssueKind[] = ["duplicate", "format", "missing", "whitespace", "outlier"];
const CATEGORY_LABELS: Record<HealthIssueKind, string> = {
  duplicate: "Duplicates",
  format: "Format problems",
  missing: "Missing values",
  whitespace: "Extra spaces",
  outlier: "Unusual values",
};
const SEVERITY_RANK = { high: 0, medium: 1, low: 2 } as const;

const TYPE_NOUN: Record<ColumnType, string> = {
  text: "text",
  number: "numbers",
  currency: "amounts",
  date: "dates",
  boolean: "yes/no values",
  email: "email addresses",
  phone: "phone numbers",
  url: "web addresses",
};

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Hide the identifying part of personal-looking values; keep enough to recognise the problem. */
export function maskValue(value: CellValue | undefined, type: ColumnType): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const text = value.trim();
  if (type === "email") {
    const at = text.lastIndexOf("@");
    return at > 0 ? `${text[0]}***${clip(text.slice(at), MAX_TEXT_LENGTH)}` : `${text.slice(0, 1)}***`;
  }
  if (type === "phone") {
    const digits = text.replace(/\D/g, "");
    return digits.length >= 2 ? `•••${digits.slice(-2)}` : "•••";
  }
  if (type === "url") {
    try {
      return new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`).host;
    } catch {
      return clip(text, MAX_TEXT_LENGTH);
    }
  }
  return clip(text, MAX_TEXT_LENGTH);
}

function titleFor(issue: HealthIssue, label: string, type: ColumnType | undefined): string {
  switch (issue.kind) {
    case "duplicate":
      return issue.column === null ? "Exact duplicate rows" : `Several rows share the same ${label}`;
    case "missing":
      return `Missing ${label}`;
    case "format":
      return issue.id.includes(":case:")
        ? `${label} is written in different ways`
        : `${label} has values that don't look like ${TYPE_NOUN[type ?? "text"]}`;
    case "whitespace":
      return `Extra spaces in ${label}`;
    case "outlier":
      return `Unusual values in ${label}`;
  }
}

export type SummaryInput = {
  report: HealthReport;
  columns: Column[];
  rows: DataRow[];
  rowsInFile: number | null;
  truncated: boolean;
  maxRows: number;
};

export function summarizeReport({ report, columns, rows, rowsInFile, truncated, maxRows }: SummaryInput): PublicHealthResult {
  const columnByKey = new Map(columns.map((c) => [c.key, c]));
  const rowById = new Map(rows.map((r) => [r.id, r]));
  let examplesLeft = MAX_EXAMPLES_TOTAL;

  const categories: PublicCategory[] = [];
  for (const kind of CATEGORY_ORDER) {
    const issues = report.issues
      .filter((i) => i.kind === kind)
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.rowIds.length - a.rowIds.length);
    if (issues.length === 0) continue;

    const affected = new Set<string>();
    for (const issue of issues) for (const id of issue.rowIds) affected.add(id);

    const shown: PublicIssue[] = issues.slice(0, MAX_ISSUES_PER_CATEGORY).map((issue) => {
      const column = issue.column ? columnByKey.get(issue.column) : undefined;
      const label = clip(column?.label ?? issue.column ?? "", MAX_LABEL_LENGTH);

      const examples: string[] = [];
      // Missing cells are empty and exact-duplicate rows span every column: row numbers say it all.
      if (column && issue.kind !== "missing" && examplesLeft > 0) {
        for (const id of issue.rowIds) {
          if (examples.length >= Math.min(MAX_EXAMPLES_PER_ISSUE, examplesLeft)) break;
          const raw = rowById.get(id)?.data[column.key];
          if (raw === null || raw === undefined) continue;
          const masked = maskValue(raw, column.type);
          if (masked === "") continue;
          // Quote whitespace examples so the stray spaces are visible.
          const text = issue.kind === "whitespace" && typeof raw === "string" ? JSON.stringify(clip(raw, MAX_TEXT_LENGTH)) : masked;
          if (!examples.includes(text)) examples.push(text);
        }
        examplesLeft -= examples.length;
      }

      return {
        title: titleFor(issue, label, column?.type),
        column: column ? label : null,
        severity: issue.severity,
        rowCount: issue.rowIds.length,
        rowNumbers: issue.rowIds
          .map((id) => (rowById.get(id)?.position ?? -1) + 1)
          .filter((n) => n > 0)
          .sort((a, b) => a - b)
          .slice(0, MAX_ROW_NUMBERS),
        examples,
        fixable: issue.fix !== null,
      };
    });

    categories.push({
      kind,
      label: CATEGORY_LABELS[kind],
      issueCount: issues.length,
      rowCount: affected.size,
      issues: shown,
      moreIssues: Math.max(0, issues.length - shown.length),
    });
  }

  return {
    score: report.score,
    issueCount: report.issues.length,
    fixableCount: report.issues.filter((i) => i.fix !== null).length,
    rowsChecked: rows.length,
    rowsInFile,
    truncated,
    maxRows,
    columnCount: columns.length,
    categories,
  };
}
