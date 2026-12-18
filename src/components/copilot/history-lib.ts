import { fitToThreadLimit } from "@/lib/chats/messages";
import { serializeMessages, type CopilotMessage } from "./storage";

/** Wait this long after the last change before saving, so a burst of edits is one request. */
export const SAVE_DELAY_MS = 1500;

/**
 * A conversation is worth saving once an assistant turn has finished: it has
 * messages, nothing is in flight, and the newest message is the assistant's
 * (a trailing user message means the reply failed or is still coming).
 */
export function canAutosave(messages: readonly CopilotMessage[], sending: boolean): boolean {
  return !sending && messages.length > 0 && messages[messages.length - 1].role === "assistant";
}

/** A comparable fingerprint of a conversation, so an unchanged one is never saved twice. */
export function signature(messages: readonly CopilotMessage[]): string {
  return serializeMessages(messages);
}

/**
 * The array sent to the server: trimmed (oldest first) to the size cap and
 * serialized by the assistant's own `serializeMessages`. Null when the newest
 * message alone is too large to save.
 */
export function toSavePayload(messages: readonly CopilotMessage[]): unknown[] | null {
  const fitted = fitToThreadLimit(messages);
  return fitted ? (JSON.parse(serializeMessages(fitted)) as unknown[]) : null;
}

/* ------------- which saved conversation this tab is working on ------------- */

const ACTIVE_PREFIX = "copilot:thread:v1:";

function activeKey(userId: string, contextKey: string): string {
  return `${ACTIVE_PREFIX}${userId}:${contextKey}`;
}

/**
 * The saved conversation open in this tab for a context: an id, "" when the
 * user started a new chat on purpose, or null when nothing was decided yet
 * (a fresh tab, where the most recent conversation is resumed).
 */
export function readActiveThread(userId: string, contextKey: string): string | null {
  try {
    return window.sessionStorage.getItem(activeKey(userId, contextKey));
  } catch {
    return null;
  }
}

export function writeActiveThread(userId: string, contextKey: string, id: string | null): void {
  try {
    window.sessionStorage.setItem(activeKey(userId, contextKey), id ?? "");
  } catch {
    // Session storage can be unavailable: the chat still works.
  }
}
