import type { QueryPlan } from "./types";

/** Charts a person may keep on one spreadsheet. Enough for a dashboard row or two, small enough to load at once. */
export const MAX_PINS = 8;

export const PIN_KINDS = ["bars", "columns", "line", "area", "donut"] as const;
export type PinKind = (typeof PIN_KINDS)[number];

export function isPinKind(value: unknown): value is PinKind {
  return typeof value === "string" && (PIN_KINDS as readonly string[]).includes(value);
}

/** JSON with object keys sorted, so the same question always gives the same text (the database does not keep key order). */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** A stable identity for a chart's question, to tell whether it is already pinned. */
export function planKey(plan: QueryPlan): string {
  return stableJson(plan);
}
