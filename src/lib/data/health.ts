/**
 * Data health check: deterministic checks over a dataset's rows. Pure; no AI.
 *
 * Every issue has a plain-language message. Where a fix is safe it is an
 * ActionPlan that goes through preview + confirm like any other change; rows
 * are addressed exactly through the `__id` pseudo column so a fix can never
 * touch a row other than the ones the issue lists.
 */
import { isEmptyCell, isValidEmail, isValidPhone, isValidUrl } from "./detect";
import { ROW_ID_COLUMN } from "./engine";
import type { ActionPlan, CellValue, Column, DataRow, HealthIssue, HealthReport } from "./types";

const MIN_ROWS_FOR_MISSING = 5;
const MIN_FILLED_RATIO = 0.8;
const MIN_ROWS_FOR_OUTLIERS = 8;
const MAX_GROUPS_PER_COLUMN = 10;
const MAX_WHITESPACE_GROUPS = 5;
const MAX_EXAMPLE_LENGTH = 40;

const SEVERITY_WEIGHT = { high: 10, medium: 5, low: 1.5 } as const;
const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;
const KIND_ORDER = { duplicate: 0, format: 1, missing: 2, whitespace: 3, outlier: 4 } as const;

export type HealthInput = {
  datasetId: string;
  columns: Column[];
  rows: DataRow[];
  now?: Date;
};

function rowsWord(n: number): string {
  return n === 1 ? "row" : "rows";
}

function fmt(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function example(v: CellValue | undefined): string {
  const s = typeof v === "number" ? fmt(v) : String(v ?? "");
  return s.length > MAX_EXAMPLE_LENGTH ? `${s.slice(0, MAX_EXAMPLE_LENGTH - 1)}…` : s;
}

function normalise(v: CellValue | undefined): string {
  if (v === null || v === undefined) return "";
  return typeof v === "string" ? v.trim().toLowerCase() : String(v);
}

function deleteRows(ids: string[]): ActionPlan {
  return { kind: "delete", where: { filters: [{ column: ROW_ID_COLUMN, op: "in", value: ids }], match: "all" } };
}

function setRows(ids: string[], column: string, value: CellValue): ActionPlan {
  return {
    kind: "update",
    where: { filters: [{ column: ROW_ID_COLUMN, op: "in", value: ids }], match: "all" },
    set: { [column]: value },
  };
}

function fits(value: CellValue, type: Column["type"]): boolean {
  switch (type) {
    case "text":
      return true;
    case "number":
    case "currency":
      return typeof value === "number";
    case "date":
      return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
    case "boolean":
      return typeof value === "boolean";
    case "email":
      return typeof value === "string" && isValidEmail(value);
    case "phone":
      return typeof value === "string" && isValidPhone(value);
    case "url":
      return typeof value === "string" && isValidUrl(value);
  }
}

const TYPE_NOUN: Record<Column["type"], { one: string; many: string }> = {
  text: { one: "text", many: "text" },
  number: { one: "a number", many: "numbers" },
  currency: { one: "an amount", many: "amounts" },
  date: { one: "a date", many: "dates" },
  boolean: { one: "a yes/no value", many: "yes/no values" },
  email: { one: "an email address", many: "email addresses" },
  phone: { one: "a phone number", many: "phone numbers" },
  url: { one: "a web address", many: "web addresses" },
};

// ---------------------------------------------------------------------------
// Individual checks
// ---------------------------------------------------------------------------

function exactDuplicates(columns: Column[], rows: DataRow[]): HealthIssue[] {
  const groups = new Map<string, DataRow[]>();
  for (const row of rows) {
    const key = columns.map((c) => normalise(row.data[c.key])).join("\u0001");
    if (key.replace(/\u0001/g, "") === "") continue;
    const g = groups.get(key);
    if (g) g.push(row);
    else groups.set(key, [row]);
  }
  const all: string[] = [];
  const extras: string[] = [];
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    g.forEach((r, i) => {
      all.push(r.id);
      if (i > 0) extras.push(r.id);
    });
  }
  if (extras.length === 0) return [];
  return [
    {
      id: "duplicate:exact",
      kind: "duplicate",
      severity: "high",
      column: null,
      rowIds: all,
      message: `${extras.length} ${rowsWord(extras.length)} ${extras.length === 1 ? "is an exact copy" : "are exact copies"} of another row.`,
      fix: deleteRows(extras),
      fixLabel: `Remove ${extras.length} duplicate ${rowsWord(extras.length)} (keep the first)`,
    },
  ];
}

function phoneKey(v: CellValue | undefined): string {
  const digits = String(v ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-10) : "";
}

function sharedContacts(columns: Column[], rows: DataRow[]): HealthIssue[] {
  const issues: HealthIssue[] = [];
  for (const col of columns) {
    if (col.type !== "email" && col.type !== "phone") continue;
    const groups = new Map<string, DataRow[]>();
    for (const row of rows) {
      const raw = row.data[col.key];
      if (isEmptyCell(raw)) continue;
      const key = col.type === "email" ? normalise(raw) : phoneKey(raw);
      if (!key) continue;
      const g = groups.get(key);
      if (g) g.push(row);
      else groups.set(key, [row]);
    }
    const dupes = [...groups.values()]
      .filter((g) => g.length > 1)
      // skip groups that are entirely exact copies: the exact-duplicate issue covers them
      .filter((g) => new Set(g.map((r) => columns.map((c) => normalise(r.data[c.key])).join("\u0001"))).size > 1)
      .sort((a, b) => b.length - a.length);

    const noun = col.type === "email" ? "the email" : "the phone number";
    dupes.slice(0, MAX_GROUPS_PER_COLUMN).forEach((g) => {
      const shown = example(g[0].data[col.key]);
      issues.push({
        id: `duplicate:${col.key}:${phoneKeyOrNorm(col, g[0])}`,
        kind: "duplicate",
        severity: "medium",
        column: col.key,
        rowIds: g.map((r) => r.id),
        message: `${g.length} ${rowsWord(g.length)} share ${noun} ${shown} (${col.label}). They may be the same person entered twice.`,
        fix: null,
        fixLabel: null,
      });
    });
    const rest = dupes.slice(MAX_GROUPS_PER_COLUMN);
    if (rest.length > 0) {
      issues.push({
        id: `duplicate:${col.key}:more`,
        kind: "duplicate",
        severity: "medium",
        column: col.key,
        rowIds: rest.flat().map((r) => r.id),
        message: `${rest.length} more ${col.label} values are shared by several rows.`,
        fix: null,
        fixLabel: null,
      });
    }
  }
  return issues;
}

function phoneKeyOrNorm(col: Column, row: DataRow): string {
  const v = row.data[col.key];
  return col.type === "email" ? normalise(v) : phoneKey(v);
}

function missingValues(columns: Column[], rows: DataRow[]): HealthIssue[] {
  if (rows.length < MIN_ROWS_FOR_MISSING) return [];
  const issues: HealthIssue[] = [];
  for (const col of columns) {
    const missing = rows.filter((r) => isEmptyCell(r.data[col.key]));
    if (missing.length === 0) continue;
    const filledRatio = (rows.length - missing.length) / rows.length;
    if (filledRatio < MIN_FILLED_RATIO) continue;
    issues.push({
      id: `missing:${col.key}`,
      kind: "missing",
      severity: missing.length / rows.length >= 0.05 ? "medium" : "low",
      column: col.key,
      rowIds: missing.map((r) => r.id),
      message: `${missing.length} ${rowsWord(missing.length)} ${missing.length === 1 ? "has" : "have"} no ${col.label}, although most rows do.`,
      fix: null,
      fixLabel: null,
    });
  }
  return issues;
}

function formatProblems(columns: Column[], rows: DataRow[]): HealthIssue[] {
  const issues: HealthIssue[] = [];
  for (const col of columns) {
    if (col.type === "text") continue;
    const bad = rows.filter((r) => {
      const v = r.data[col.key];
      return !isEmptyCell(v) && v !== undefined && !fits(v as CellValue, col.type);
    });
    if (bad.length === 0) continue;
    const sample = example(bad[0].data[col.key]);
    issues.push({
      id: `format:${col.key}`,
      kind: "format",
      severity: col.type === "email" ? "medium" : col.type === "phone" || col.type === "url" ? "low" : "medium",
      column: col.key,
      rowIds: bad.map((r) => r.id),
      message:
        bad.length === 1
          ? `1 value in ${col.label} doesn't look like ${TYPE_NOUN[col.type].one} ("${sample}").`
          : `${bad.length} values in ${col.label} don't look like ${TYPE_NOUN[col.type].many} (for example "${sample}").`,
      fix: null,
      fixLabel: null,
    });
  }
  return issues;
}

function inconsistentCapitalisation(columns: Column[], rows: DataRow[]): HealthIssue[] {
  const issues: HealthIssue[] = [];
  for (const col of columns) {
    if (col.type !== "text") continue;
    const byLower = new Map<string, Map<string, DataRow[]>>();
    let nonEmpty = 0;
    for (const row of rows) {
      const v = row.data[col.key];
      if (typeof v !== "string" || v.trim() === "") continue;
      nonEmpty += 1;
      const trimmed = v.trim();
      const lower = trimmed.toLowerCase();
      const variants = byLower.get(lower) ?? new Map<string, DataRow[]>();
      const list = variants.get(trimmed) ?? [];
      list.push(row);
      variants.set(trimmed, list);
      byLower.set(lower, variants);
    }
    // Only categories (few distinct values), not free text like names or notes.
    const categorical = byLower.size <= 50 && (nonEmpty < 6 || byLower.size <= nonEmpty / 2);
    if (!categorical) continue;

    const groups = [...byLower.entries()]
      .filter(([, variants]) => variants.size > 1)
      .map(([lower, variants]) => {
        const sorted = [...variants.entries()].sort((a, b) => {
          const ca = a[1].length;
          const cb = b[1].length;
          if (ca !== cb) return cb - ca;
          const capA = /^\p{Lu}/u.test(a[0]) ? 0 : 1;
          const capB = /^\p{Lu}/u.test(b[0]) ? 0 : 1;
          return capA - capB;
        });
        return { lower, canonical: sorted[0][0], sorted };
      })
      .sort((a, b) => b.sorted.reduce((n, [, l]) => n + l.length, 0) - a.sorted.reduce((n, [, l]) => n + l.length, 0));

    for (const g of groups.slice(0, MAX_GROUPS_PER_COLUMN)) {
      const names = g.sorted.map(([v]) => `"${example(v)}"`);
      const needFix = g.sorted.filter(([v]) => v !== g.canonical).flatMap(([, list]) => list);
      issues.push({
        id: `format:${col.key}:case:${g.lower}`,
        kind: "format",
        severity: "low",
        column: col.key,
        rowIds: needFix.map((r) => r.id),
        message: `${col.label} is written ${g.sorted.length} different ways: ${names.join(", ")}.`,
        fix: setRows(needFix.map((r) => r.id), col.key, g.canonical),
        fixLabel: `Standardise to "${example(g.canonical)}"`,
      });
    }
  }
  return issues;
}

function whitespaceProblems(columns: Column[], rows: DataRow[]): HealthIssue[] {
  const issues: HealthIssue[] = [];
  for (const col of columns) {
    const groups = new Map<string, DataRow[]>();
    for (const row of rows) {
      const v = row.data[col.key];
      if (typeof v !== "string" || v === v.trim()) continue;
      const list = groups.get(v.trim()) ?? [];
      list.push(row);
      groups.set(v.trim(), list);
    }
    const ordered = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
    ordered.slice(0, MAX_WHITESPACE_GROUPS).forEach(([trimmed, list]) => {
      issues.push({
        id: `whitespace:${col.key}:${trimmed.toLowerCase()}`,
        kind: "whitespace",
        severity: "low",
        column: col.key,
        rowIds: list.map((r) => r.id),
        message:
          trimmed === ""
            ? `${list.length} ${list.length === 1 ? "cell" : "cells"} in ${col.label} contain only spaces.`
            : `${list.length} ${list.length === 1 ? "cell" : "cells"} in ${col.label} ${list.length === 1 ? "has" : "have"} extra spaces around "${example(trimmed)}".`,
        fix: setRows(list.map((r) => r.id), col.key, trimmed === "" ? null : trimmed),
        fixLabel: "Trim extra spaces",
      });
    });
    const rest = ordered.slice(MAX_WHITESPACE_GROUPS);
    if (rest.length > 0) {
      const restRows = rest.flatMap(([, l]) => l);
      issues.push({
        id: `whitespace:${col.key}:more`,
        kind: "whitespace",
        severity: "low",
        column: col.key,
        rowIds: restRows.map((r) => r.id),
        message: `${restRows.length} more cells in ${col.label} have extra spaces. Fix the ones above and run the check again.`,
        fix: null,
        fixLabel: null,
      });
    }
  }
  return issues;
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function outliers(columns: Column[], rows: DataRow[]): HealthIssue[] {
  const issues: HealthIssue[] = [];
  for (const col of columns) {
    if (col.type !== "number" && col.type !== "currency") continue;
    const nums = rows.flatMap((r) => {
      const v = r.data[col.key];
      return typeof v === "number" ? [{ id: r.id, v }] : [];
    });
    if (nums.length < MIN_ROWS_FOR_OUTLIERS) continue;
    const sorted = nums.map((n) => n.v).sort((a, b) => a - b);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    if (iqr <= 0) continue;
    const high = q3 + 3 * iqr;
    const low = q1 - 3 * iqr;
    const odd = nums.filter((n) => n.v > high || n.v < low);
    if (odd.length === 0) continue;
    const hasHigh = odd.some((n) => n.v > high);
    const hasLow = odd.some((n) => n.v < low);
    const extreme = odd.reduce((a, b) => (Math.abs(b.v - (q1 + q3) / 2) > Math.abs(a.v - (q1 + q3) / 2) ? b : a));
    issues.push({
      id: `outlier:${col.key}`,
      kind: "outlier",
      severity: "low",
      column: col.key,
      rowIds: odd.map((n) => n.id),
      message: `${odd.length} ${odd.length === 1 ? "value" : "values"} in ${col.label} ${odd.length === 1 ? "is" : "are"} unusually ${hasHigh && hasLow ? "large or small" : hasHigh ? "large" : "small"} compared with the rest (for example ${fmt(extreme.v)}). Worth a quick check for typos.`,
      fix: null,
      fixLabel: null,
    });
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

/** 100 minus weighted issues; bigger and more widespread problems cost more. Never below 0. */
export function scoreIssues(issues: HealthIssue[], rowCount: number): number {
  if (rowCount <= 0) return 100;
  let penalty = 0;
  for (const issue of issues) {
    const share = Math.min(1, (issue.rowIds.length / rowCount) * 4);
    penalty += SEVERITY_WEIGHT[issue.severity] * (0.5 + 0.5 * share);
  }
  return Math.max(0, Math.round(100 - penalty));
}

export function runHealthCheck({ datasetId, columns, rows, now = new Date() }: HealthInput): HealthReport {
  const ordered = [...rows].sort((a, b) => a.position - b.position);
  const issues: HealthIssue[] = [
    ...exactDuplicates(columns, ordered),
    ...sharedContacts(columns, ordered),
    ...formatProblems(columns, ordered),
    ...inconsistentCapitalisation(columns, ordered),
    ...missingValues(columns, ordered),
    ...whitespaceProblems(columns, ordered),
    ...outliers(columns, ordered),
  ];
  // Stable ordering: most important first.
  const withIndex = issues.map((issue, index) => ({ issue, index }));
  withIndex.sort(
    (a, b) =>
      SEVERITY_ORDER[a.issue.severity] - SEVERITY_ORDER[b.issue.severity] ||
      KIND_ORDER[a.issue.kind] - KIND_ORDER[b.issue.kind] ||
      a.index - b.index,
  );
  const sorted = withIndex.map((x) => x.issue);
  return {
    datasetId,
    checkedAt: now.toISOString(),
    rowCount: rows.length,
    score: scoreIssues(sorted, rows.length),
    issues: sorted,
  };
}
