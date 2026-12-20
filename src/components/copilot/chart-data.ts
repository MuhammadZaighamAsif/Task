import { MAX_GROUPS } from "@/lib/data/engine";
import type { CellValue, Column, ColumnType, DateBucket, QueryResult } from "@/lib/data/types";
import { formatCell } from "./format";

/**
 * Turns a computed QueryResult into something a chart can draw. Pure and
 * deterministic: it only reshapes numbers the engine already computed (never
 * model text), and returns null when a chart would not help, so the table
 * stays the answer.
 */

/** Bars shown before the rest are folded into "Other". */
export const MAX_BARS = 12;
/** Most points of a time series; a column chart up to MAX_COLUMNS, a line beyond that. */
export const MAX_SERIES_POINTS = 60;
export const MAX_COLUMNS = 12;
const MAX_LISTED_IN_SUMMARY = 6;

export type ChartPoint = {
  /** Short text for the axis (the caller truncates visually; `full` is the title/tooltip). */
  label: string;
  full: string;
  value: number;
  /** The value as the user reads it: currency symbol, thousands separators. */
  text: string;
  /** The folded "Other" bar: drawn in a muted colour. */
  other?: boolean;
};

/** How a chart is drawn. The data is the same for every kind; `availableKinds` says which suit it. */
export type ChartKind = "bars" | "columns" | "line" | "area" | "donut";

export type ChartSpec = {
  kind: ChartKind;
  /** The points run along a time axis (dates), so they read left to right as a trend. */
  temporal: boolean;
  /** The points are parts of a whole (counts and sums), so shares and a donut make sense. */
  additive: boolean;
  /** The points added together, and as text; only for additive charts. */
  total: number;
  totalText: string | null;
  /** What is measured and how it is split, e.g. "Total Amount by Status". */
  title: string;
  points: ChartPoint[];
  /** Largest value, never below 0: the scale starts at zero. */
  max: number;
  /** A line about what is not drawn ("and 5 more groups"), or null. */
  note: string | null;
  /** One sentence for screen readers (the table is the full accessible fallback). */
  summary: string;
};

type ValueFormat = { type: ColumnType; currency?: string };

function formatValue(value: number, format: ValueFormat): string {
  return formatCell(value, format.type, format.currency);
}

/** Compact axis text: 1.2K, 3.4M. */
export function formatCompact(value: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

/** A round number at or above `max`, so the top of a scale is easy to read (1 to 2 to 5 to 10 times a power of ten). */
export function niceCeil(max: number): number {
  if (!(max > 0) || !Number.isFinite(max)) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  const unit = max / power;
  const step = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10;
  return step * power;
}

/** A round axis for `max`: ticks at 0 and evenly spaced round steps, with about `want` of them. */
export function niceAxis(max: number, want: number): { top: number; ticks: number[] } {
  if (!(max > 0) || !Number.isFinite(max)) return { top: 1, ticks: [0, 1] };
  const raw = max / Math.max(1, want - 1);
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  const step = (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * power;
  const count = Math.max(1, Math.ceil(max / step - 1e-9));
  return { top: step * count, ticks: Array.from({ length: count + 1 }, (_, i) => step * i) };
}

function keyLabel(key: CellValue): string {
  if (key === null || key === "") return "(empty)";
  if (typeof key === "boolean") return key ? "Yes" : "No";
  return String(key).trim() || "(empty)";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-03" becomes "Mar 2026", "2026" stays, a full date reads like the table shows it. */
export function dateKeyLabel(key: string, bucket?: DateBucket): string {
  if (bucket === "year") return key.slice(0, 4);
  const month = /^(\d{4})-(\d{2})$/.exec(key);
  if (month) {
    const name = MONTHS[Number(month[2]) - 1];
    return name ? `${name} ${month[1]}` : key;
  }
  return formatCell(key, "date");
}

function summarise(title: string, points: readonly ChartPoint[], note: string | null): string {
  const listed = points.slice(0, MAX_LISTED_IN_SUMMARY).map((p) => `${p.full} ${p.text}`);
  const rest = points.length - listed.length;
  return `${title}. ${listed.join(", ")}${rest > 0 ? `, and ${rest} more` : ""}.${note ? ` ${note}` : ""}`;
}

const KIND_NOUNS: Record<ChartKind, string> = { bars: "Bar", columns: "Column", line: "Line", area: "Area", donut: "Donut" };

function chartFor(
  kind: ChartKind,
  title: string,
  points: ChartPoint[],
  note: string | null,
  flags: { temporal: boolean; additive: boolean; format?: (value: number) => string },
): ChartSpec {
  const max = Math.max(0, ...points.map((p) => p.value));
  const total = flags.additive ? points.reduce((sum, p) => sum + p.value, 0) : 0;
  return {
    kind,
    temporal: flags.temporal,
    additive: flags.additive,
    total,
    totalText: flags.additive && flags.format ? flags.format(total) : null,
    title,
    points,
    max,
    note,
    summary: `${KIND_NOUNS[kind]} chart of ${summarise(title, points, note)}`,
  };
}

/** The ways this data can be drawn, best first. A donut only for a few positive parts of a whole. */
export function availableKinds(spec: ChartSpec): ChartKind[] {
  if (spec.temporal) return ["columns", "line", "area"];
  const kinds: ChartKind[] = ["bars"];
  if (spec.points.length <= 6) kinds.push("columns");
  if (spec.additive && spec.points.length >= 2 && spec.points.length <= 8 && spec.points.every((p) => p.value > 0)) kinds.push("donut");
  return kinds;
}

/** The same chart drawn another way (the summary changes with it). */
export function withKind(spec: ChartSpec, kind: ChartKind): ChartSpec {
  if (spec.kind === kind) return spec;
  return { ...spec, kind, summary: spec.summary.replace(/^\w+ chart of/, `${KIND_NOUNS[kind]} chart of`) };
}

type Groups = Extract<QueryResult, { kind: "groups" }>;

/** A group's value as the user reads it: counts plain, sums and averages in the column's own format. */
export function formatGroupValue(result: Groups, value: number): string {
  const column = result.valueColumn;
  return formatValue(value, {
    type: result.fn === "count" || !column ? "number" : column.type,
    ...(result.fn !== "count" && column?.currency ? { currency: column.currency } : {}),
  });
}

/** A group's name: dates and months read like people write them. */
export function formatGroupKey(result: Groups, key: CellValue): string {
  const bucket = result.groupColumn?.bucket;
  if (typeof key === "string" && key !== "" && (bucket || result.groupColumn?.type === "date")) return dateKeyLabel(key, bucket);
  return keyLabel(key);
}

function groupsChart(result: Groups): ChartSpec | null {
  const format = (value: number) => formatGroupValue(result, value);
  if (result.groups.length < 2 || result.groups.some((g) => !Number.isFinite(g.value) || g.value < 0)) return null;

  const groupType = result.groupColumn?.type;
  const bucket = result.groupColumn?.bucket;

  // Dates read as a time series: oldest first, undated rows left out (the table still lists them).
  if (bucket || groupType === "date") {
    const dated = result.groups
      .filter((g): g is { key: string; value: number } => typeof g.key === "string" && g.key !== "")
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-MAX_SERIES_POINTS);
    if (dated.length < 2) return null;
    const points: ChartPoint[] = dated.map((g) => {
      const label = dateKeyLabel(g.key, bucket);
      return { label, full: label, value: g.value, text: format(g.value) };
    });
    const skipped = result.groups.length - dated.length;
    const note = skipped > 0 ? `${skipped} ${skipped === 1 ? "group" : "groups"} without a date ${skipped === 1 ? "is" : "are"} only in the table.` : null;
    return chartFor(dated.length <= MAX_COLUMNS ? "columns" : "line", result.label, points, note, { temporal: true, additive: result.fn === "count" || result.fn === "sum", format });
  }

  const sorted = [...result.groups].sort((a, b) => b.value - a.value);
  const shown = sorted.slice(0, MAX_BARS);
  const points: ChartPoint[] = shown.map((g) => {
    const label = keyLabel(g.key);
    return { label, full: label, value: g.value, text: format(g.value) };
  });
  const hidden = sorted.slice(MAX_BARS);
  let note: string | null = null;
  if (hidden.length > 0) {
    // The engine caps groups, so "Other" is only a true total when nothing was cut before it got here.
    const complete = result.groups.length < MAX_GROUPS;
    if ((result.fn === "count" || result.fn === "sum") && complete) {
      const total = hidden.reduce((sum, g) => sum + g.value, 0);
      const label = `Other (${hidden.length})`;
      points.push({ label, full: `Other: ${hidden.length} more ${hidden.length === 1 ? "group" : "groups"}`, value: total, text: format(total), other: true });
    } else {
      note = `${hidden.length} more ${hidden.length === 1 ? "group is" : "groups are"} in the table.`;
    }
  }
  // The "Other" bar is a true total only when it exists; with hidden groups left out, the parts are not the whole.
  return chartFor("bars", result.label, points, note, { temporal: false, additive: (result.fn === "count" || result.fn === "sum") && hidden.length === 0 || points.some((p) => p.other), format });
}

const LABEL_TYPES: readonly ColumnType[] = ["text", "email", "phone", "url"];

function rowsChart(result: Extract<QueryResult, { kind: "rows" }>): ChartSpec | null {
  if (!result.sort) return null;
  const sortKey = result.sort.column;
  const valueColumn = result.columns.find((c) => c.key === sortKey);
  if (!valueColumn || (valueColumn.type !== "number" && valueColumn.type !== "currency")) return null;
  const labelColumn: Column | undefined =
    result.columns.find((c) => c.key !== sortKey && LABEL_TYPES.includes(c.type)) ?? result.columns.find((c) => c.key !== sortKey && c.type !== "number" && c.type !== "currency");
  if (!labelColumn) return null;

  const all: ChartPoint[] = [];
  for (const row of result.rows) {
    const raw = row.data[sortKey];
    if (typeof raw !== "number" || !Number.isFinite(raw)) continue;
    const label = formatCell(row.data[labelColumn.key], labelColumn.type, labelColumn.currency);
    const text = label === "—" ? "(empty)" : label;
    all.push({ label: text, full: text, value: raw, text: formatCell(raw, valueColumn.type, valueColumn.currency) });
  }
  const points = all.slice(0, MAX_BARS);
  if (points.length < 2 || points.some((p) => p.value < 0)) return null;

  const title = `${result.sort.direction === "desc" ? "Highest" : "Lowest"} ${points.length} by ${valueColumn.label}`;
  const cut = all.length - points.length;
  const note = cut > 0 ? `${cut} more ${cut === 1 ? "row is" : "rows are"} in the table.` : null;
  return chartFor("bars", title, points, note, { temporal: false, additive: false });
}

/** A chart for this result, or null when a table is the better (or only) view. */
export function buildChart(result: QueryResult): ChartSpec | null {
  switch (result.kind) {
    case "groups":
      return groupsChart(result);
    case "rows":
      return rowsChart(result);
    default:
      return null;
  }
}
