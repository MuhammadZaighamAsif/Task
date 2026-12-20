import type { Column, QueryResult } from "@/lib/data/types";
import { formatNumber } from "@/lib/ai/data-copilot";
import { formatGroupKey, formatGroupValue } from "./chart-data";
import { formatCell } from "./format";

/**
 * A computed answer as plain text, for the Copy button. Tables come out tab-separated, so pasting
 * into Excel or Google Sheets fills real cells. Only what the engine computed is used.
 */

/** The number of a "value" result as people read it: money when it measures a currency column. */
export function formatValueResult(result: Extract<QueryResult, { kind: "value" }>): string {
  if (result.value === null) return "—";
  const column = result.valueColumn;
  return column ? formatCell(result.value, column.type, column.currency) : formatNumber(result.value);
}

/** One spreadsheet cell: a tab or line break inside a value would shift the columns when pasted. */
const cell = (text: string) => text.replace(/[\t\r\n]+/g, " ").trim();

const tsv = (header: readonly string[], lines: readonly (readonly string[])[]) =>
  [header, ...lines].map((line) => line.map(cell).join("\t")).join("\n");

function rowsTable(columns: readonly Column[], rows: readonly { data: Record<string, unknown> }[]): string {
  return tsv(
    columns.map((c) => c.label),
    rows.map((row) => columns.map((c) => formatCell(row.data[c.key] as never, c.type, c.currency))),
  );
}

export function resultToText(result: QueryResult): string {
  switch (result.kind) {
    case "value":
      return `${result.label}: ${formatValueResult(result)}`;
    case "groups": {
      if (result.groups.length === 0) return result.label;
      const table = tsv(
        [result.groupColumn?.label ?? "Group", result.fn === "count" ? "Rows" : (result.valueColumn?.label ?? "Value")],
        result.groups.map((g) => [formatGroupKey(result, g.key), formatGroupValue(result, g.value)]),
      );
      return `${result.label}\n${table}`;
    }
    case "rows":
      return result.rows.length === 0 ? "No rows match." : rowsTable(result.columns, result.rows);
    case "compare":
      if (result.mode === "only_in_other") return [result.label, ...result.values].join("\n");
      return result.rows.length === 0 ? result.label : `${result.label}\n${rowsTable(result.columns, result.rows)}`;
  }
}

/** One CSV field. Quoted when needed, and a leading = + - @ is defused so Excel never runs it as a formula. */
function csvField(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && (/^[=@\t\r]/.test(text) || (/^[+-]/.test(text) && !/^[+-]?[\d\s().-]+$/.test(text)))) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csvLine = (fields: readonly (string | number | boolean | null | undefined)[]) => fields.map(csvField).join(",");

/**
 * An answer as a CSV file, or null for answers that are a single number. Values are the raw ones
 * (numbers stay numbers, dates stay ISO), not the display text, so the file is usable in a spreadsheet.
 */
export function resultToCsv(result: QueryResult): string | null {
  const bom = "\uFEFF";
  switch (result.kind) {
    case "value":
      return null;
    case "groups": {
      if (result.groups.length === 0) return null;
      const header = [result.groupColumn?.label ?? "Group", result.fn === "count" ? "Rows" : (result.valueColumn?.label ?? "Value")];
      return bom + [csvLine(header), ...result.groups.map((g) => csvLine([formatGroupKey(result, g.key), g.value]))].join("\r\n");
    }
    case "rows":
    case "compare": {
      if (result.kind === "compare" && result.mode === "only_in_other") {
        return result.values.length === 0 ? null : bom + [csvLine(["Value"]), ...result.values.map((v) => csvLine([v]))].join("\r\n");
      }
      if (result.rows.length === 0) return null;
      const lines = result.rows.map((row) => csvLine(result.columns.map((c) => row.data[c.key] as string | number | boolean | null | undefined)));
      return bom + [csvLine(result.columns.map((c) => c.label)), ...lines].join("\r\n");
    }
  }
}

/** A filename for a downloaded answer: the question's label, trimmed to something safe. */
export function resultFilename(label: string, now: Date = new Date()): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "answer";
  return `${base}-${now.toISOString().slice(0, 10)}.csv`;
}
