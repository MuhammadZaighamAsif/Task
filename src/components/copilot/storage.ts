import type { ActionPreview, QueryResult } from "@/lib/data/types";
import type { CopilotPart } from "@/lib/ai/data-copilot";
import { parseTabChange, type TabChange } from "@/lib/data/workbook";
import { isActionPreview, isQueryResult, parseParts } from "./api";

export type PreviewState = "pending" | "applying" | "applied" | "cancelled" | "stale";
export type UndoState = "available" | "undoing" | "undone";

export type CopilotMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** A computed answer shown under the text. */
  result?: QueryResult;
  /** Several answers of a multi-part message, in order. Older messages only have `result`. */
  parts?: CopilotPart[];
  /** A proposed change; nothing is applied until the user confirms. */
  preview?: ActionPreview;
  /** A proposed change to the workbook's tabs; it waits for confirmation like `preview` and uses the same `previewState`. */
  tabChange?: TabChange;
  previewState?: PreviewState;
  /** Set on the "Done" message that follows a confirmed action. */
  undo?: { changeId: string; state: UndoState };
  /** How long the answer took, in milliseconds (shown in the message footer). */
  tookMs?: number;
};

export const MAX_STORED_MESSAGES = 40;
/** Rows of a stored result kept in session storage (the UI shows 10). */
const STORED_RESULT_ROWS = 10;

const KEY_PREFIX = "copilot:conversation:v1:";

export function storageKey(userId: string, contextKey: string): string {
  return `${KEY_PREFIX}${userId}:${contextKey}`;
}

const PREVIEW_STATES: readonly PreviewState[] = ["pending", "applying", "applied", "cancelled", "stale"];
const UNDO_STATES: readonly UndoState[] = ["available", "undoing", "undone"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Read one stored message. A preview that was waiting for confirmation is
 * marked stale: the table may have changed since, so the user must ask again
 * instead of confirming something they can no longer see accurately.
 */
export function parseStoredMessage(value: unknown): CopilotMessage | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || typeof value.content !== "string" || value.content.length === 0) return null;
  if (value.role !== "user" && value.role !== "assistant") return null;

  const message: CopilotMessage = { id: value.id, role: value.role, content: value.content };
  if (typeof value.tookMs === "number" && Number.isFinite(value.tookMs) && value.tookMs >= 0) message.tookMs = Math.round(value.tookMs);
  if (isQueryResult(value.result)) message.result = value.result;
  const parts = parseParts(value.parts);
  if (parts) message.parts = parts;
  if (isActionPreview(value.preview)) {
    message.preview = value.preview;
    const stored = PREVIEW_STATES.find((s) => s === value.previewState);
    message.previewState = stored === undefined || stored === "pending" || stored === "applying" ? "stale" : stored;
  }
  const tabChange = parseTabChange(value.tabChange);
  if (tabChange) {
    message.tabChange = tabChange;
    const stored = PREVIEW_STATES.find((s) => s === value.previewState);
    message.previewState = stored === undefined || stored === "pending" || stored === "applying" ? "stale" : stored;
  }
  if (isRecord(value.undo) && typeof value.undo.changeId === "string") {
    const storedState = value.undo.state;
    const stored = UNDO_STATES.find((s) => s === storedState);
    message.undo = { changeId: value.undo.changeId, state: stored === undefined || stored === "undoing" ? "available" : stored };
  }
  return message;
}

export function parseStoredMessages(raw: string | null): CopilotMessage[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const out: CopilotMessage[] = [];
    for (const item of data) {
      const message = parseStoredMessage(item);
      if (message) out.push(message);
    }
    return out.slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

/** Keep stored conversations small: long row lists are cut to what the UI shows. */
export function serializeMessages(messages: readonly CopilotMessage[]): string {
  const slimResult = (result: QueryResult): QueryResult =>
    (result.kind === "rows" || result.kind === "compare") && result.rows.length > STORED_RESULT_ROWS
      ? { ...result, rows: result.rows.slice(0, STORED_RESULT_ROWS) }
      : result;
  const slim = messages.slice(-MAX_STORED_MESSAGES).map((m) => ({
    ...m,
    ...(m.result ? { result: slimResult(m.result) } : {}),
    ...(m.parts ? { parts: m.parts.map((p) => ({ ...p, result: slimResult(p.result) })) } : {}),
  }));
  return JSON.stringify(slim);
}

export function loadMessages(userId: string, contextKey: string): CopilotMessage[] {
  try {
    return parseStoredMessages(window.sessionStorage.getItem(storageKey(userId, contextKey)));
  } catch {
    return [];
  }
}

export function saveMessages(userId: string, contextKey: string, messages: readonly CopilotMessage[]): void {
  try {
    const key = storageKey(userId, contextKey);
    if (messages.length === 0) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, serializeMessages(messages));
  } catch {
    // Storage can be unavailable (private mode, quota): the chat still works.
  }
}
