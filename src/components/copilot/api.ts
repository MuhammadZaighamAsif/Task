import type { CopilotPart } from "@/lib/ai/data-copilot";
import type { ActionPreview, QueryResult } from "@/lib/data/types";
import { parseTabChange, type TabChange } from "@/lib/data/workbook";

/** Defensive guards for what the server returns: the UI never trusts a shape it hasn't checked. */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isQueryResult(value: unknown): value is QueryResult {
  if (!isRecord(value)) return false;
  switch (value.kind) {
    case "rows":
      return (
        typeof value.total === "number" &&
        Array.isArray(value.columns) &&
        Array.isArray(value.rows) &&
        value.rows.every((row) => isRecord(row) && isRecord(row.data))
      );
    case "value":
      return typeof value.label === "string" && (typeof value.value === "number" || value.value === null);
    case "groups":
      return (
        typeof value.label === "string" &&
        Array.isArray(value.groups) &&
        value.groups.every((g) => isRecord(g) && typeof g.value === "number")
      );
    case "compare":
      return (
        typeof value.label === "string" &&
        typeof value.total === "number" &&
        Array.isArray(value.columns) &&
        Array.isArray(value.rows) &&
        value.rows.every((row) => isRecord(row) && isRecord(row.data)) &&
        Array.isArray(value.values)
      );
    default:
      return false;
  }
}

/** The answers of a multi-part reply; null when any item is malformed (nothing half-trusted is shown). */
export function parseParts(value: unknown): CopilotPart[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const out: CopilotPart[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.text !== "string" || !isQueryResult(item.result)) return null;
    out.push({ text: item.text, result: item.result });
  }
  return out;
}

export function isActionPreview(value: unknown): value is ActionPreview {
  if (!isRecord(value)) return false;
  return (
    isRecord(value.plan) &&
    typeof value.plan.kind === "string" &&
    typeof value.summary === "string" &&
    typeof value.affected === "number" &&
    typeof value.truncated === "boolean" &&
    Array.isArray(value.changes) &&
    value.changes.every((c) => isRecord(c))
  );
}

export type Usage = { used: number; max: number };

export function isUsage(value: unknown): value is Usage {
  return isRecord(value) && typeof value.used === "number" && typeof value.max === "number";
}

export type CopilotReply = {
  reply: string;
  result?: QueryResult;
  /** Several answers, in the order asked (multi-part messages). */
  parts?: CopilotPart[];
  preview?: ActionPreview;
  /** A proposed change to the workbook's tabs. */
  tabChange?: TabChange;
  usage?: Usage;
};

/** A successful assistant response, or null when it isn't one. */
export function parseReply(body: unknown): CopilotReply | null {
  if (!isRecord(body) || typeof body.reply !== "string" || body.reply.trim() === "") return null;
  return {
    reply: body.reply,
    result: isQueryResult(body.result) ? body.result : undefined,
    parts: parseParts(body.parts) ?? undefined,
    preview: isActionPreview(body.preview) ? body.preview : undefined,
    tabChange: parseTabChange(body.tabChange) ?? undefined,
    usage: isUsage(body.usage) ? body.usage : undefined,
  };
}
