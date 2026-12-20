import type { CellValue, Column, ColumnType, Filter, FilterOp, ResultWhere, Where } from "@/lib/data/types";
import { parseInput } from "./format";

const TEXT_OPS: readonly FilterOp[] = ["contains", "not_contains", "eq", "neq", "is_empty", "not_empty"];
const NUMBER_OPS: readonly FilterOp[] = ["eq", "neq", "gt", "gte", "lt", "lte", "is_empty", "not_empty"];

/** The filter operators that make sense for each column type, in menu order. */
export const OPS_BY_TYPE: Record<ColumnType, readonly FilterOp[]> = {
  text: TEXT_OPS,
  email: TEXT_OPS,
  phone: TEXT_OPS,
  url: TEXT_OPS,
  number: NUMBER_OPS,
  currency: NUMBER_OPS,
  date: NUMBER_OPS,
  boolean: ["eq", "is_empty", "not_empty"],
};

export function operatorsFor(type: ColumnType): readonly FilterOp[] {
  return OPS_BY_TYPE[type];
}

const GENERIC_LABELS: Record<FilterOp, string> = {
  eq: "is",
  neq: "is not",
  contains: "contains",
  not_contains: "does not contain",
  gt: "is greater than",
  gte: "is at least",
  lt: "is less than",
  lte: "is at most",
  is_empty: "is empty",
  not_empty: "is not empty",
  in: "is one of",
};

const DATE_LABELS: Partial<Record<FilterOp, string>> = {
  gt: "is after",
  gte: "is on or after",
  lt: "is before",
  lte: "is on or before",
};

/** Plain-language operator name, worded for the column type ("is after" for dates). */
export function opLabel(op: FilterOp, type: ColumnType): string {
  if (type === "date" && DATE_LABELS[op]) return DATE_LABELS[op] as string;
  return GENERIC_LABELS[op];
}

export function opNeedsValue(op: FilterOp): boolean {
  return op !== "is_empty" && op !== "not_empty";
}

/** A filter as edited in the UI: the value is still the raw text the person typed. */
export type FilterChip = {
  id: string;
  column: string;
  op: FilterOp;
  value: string;
};

/** Convert a chip into an API filter, or `null` when it is incomplete or invalid. */
export function chipToFilter(chip: FilterChip, columns: readonly Column[]): Filter | null {
  const column = columns.find((c) => c.key === chip.column);
  if (!column) return null;
  if (!operatorsFor(column.type).includes(chip.op)) return null;
  if (!opNeedsValue(chip.op)) return { column: column.key, op: chip.op };

  const text = chip.value.trim();
  if (text === "") return null;

  const textual = chip.op === "contains" || chip.op === "not_contains";
  if (textual) return { column: column.key, op: chip.op, value: text };

  const parsed = parseInput(text, column.type);
  if (!parsed.ok || parsed.value === null) return null;
  return { column: column.key, op: chip.op, value: parsed.value as CellValue };
}

/** The `Where` sent to the API for the current chips, or `null` when there is nothing to filter by. */
export function buildWhere(chips: readonly FilterChip[], match: Where["match"], columns: readonly Column[]): Where | null {
  const filters = chips.map((chip) => chipToFilter(chip, columns)).filter((f): f is Filter => f !== null);
  return filters.length === 0 ? null : { filters, match };
}

/** True when the chip can be applied (used to disable the "Add filter" button). */
export function isChipValid(chip: FilterChip, columns: readonly Column[]): boolean {
  return chipToFilter(chip, columns) !== null;
}

function displayValue(chip: FilterChip, type: ColumnType): string {
  if (type === "boolean") {
    const parsed = parseInput(chip.value, "boolean");
    if (parsed.ok && typeof parsed.value === "boolean") return parsed.value ? "Yes" : "No";
  }
  return chip.value.trim();
}

/** Short readable text for a chip: `Status is "Overdue"`. */
export function describeChip(chip: FilterChip, columns: readonly Column[]): string {
  const column = columns.find((c) => c.key === chip.column);
  if (!column) return "Unknown filter";
  const label = opLabel(chip.op, column.type);
  if (!opNeedsValue(chip.op)) return `${column.label} ${label}`;
  const value = displayValue(chip, column.type);
  const quoted = column.type === "text" || column.type === "email" || column.type === "phone" || column.type === "url";
  return `${column.label} ${label} ${quoted ? `"${value}"` : value}`;
}

/** The first operator to preselect for a column type. */
export function defaultOp(type: ColumnType): FilterOp {
  return type === "text" || type === "email" || type === "phone" || type === "url" ? "contains" : "eq";
}

let counter = 0;
export function newChipId(): string {
  counter += 1;
  return `f${Date.now().toString(36)}${counter}`;
}

/** The text a chip holds for a filter value (what the person would have typed). */
function chipText(value: CellValue): string {
  return typeof value === "boolean" ? (value ? "true" : "false") : String(value);
}

/** An API filter as a chip the table can show, or null when the table's filter builder cannot express it. */
export function filterToChip(filter: Filter, columns: readonly Column[]): FilterChip | null {
  const column = columns.find((c) => c.key === filter.column);
  if (!column || !operatorsFor(column.type).includes(filter.op)) return null;
  if (!opNeedsValue(filter.op)) return { id: newChipId(), column: column.key, op: filter.op, value: "" };
  const value = filter.value;
  if (value === undefined || value === null || Array.isArray(value)) return null;
  const chip: FilterChip = { id: newChipId(), column: column.key, op: filter.op, value: chipText(value) };
  // Only offer it when the table would read the chip back as the same filter.
  const back = chipToFilter(chip, columns);
  return back && back.op === filter.op && String(back.value) === String(value) ? chip : null;
}

/** The chips for an answer's filters, or null when any filter cannot be shown in the table (then no button is offered). */
export function whereToChips(where: ResultWhere, columns: readonly Column[]): FilterChip[] | null {
  const chips: FilterChip[] = [];
  for (const filter of where.filters) {
    const chip = filterToChip(filter, columns);
    if (!chip) return null;
    chips.push(chip);
  }
  return chips.length > 0 ? chips : null;
}
