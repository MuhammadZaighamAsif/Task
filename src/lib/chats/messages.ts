import { parseStoredMessages, serializeMessages, type CopilotMessage } from "@/components/copilot/storage";
import { ChatTooLargeError, EmptyChatError } from "./errors";
import { MAX_THREAD_BYTES } from "./limits";
import { titleFromMessages } from "./title";

/**
 * The message shape belongs to the assistant. Everything here goes through
 * `parseStoredMessages` / `serializeMessages` and only reads `role` and
 * `content` (for titles), so a changed shape keeps working.
 */

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * Client side: drop the oldest messages until the conversation fits the size
 * cap. Null when even the newest message alone is too large to save.
 */
export function fitToThreadLimit(messages: readonly CopilotMessage[]): CopilotMessage[] | null {
  let kept = [...messages];
  while (kept.length > 0) {
    if (byteLength(serializeMessages(kept)) <= MAX_THREAD_BYTES) return kept;
    kept = kept.slice(1);
  }
  return null;
}

export type PreparedMessages = {
  /** What goes in the jsonb column. */
  messages: unknown[];
  count: number;
  /** Title taken from the first user message. */
  title: string;
};

/** Server side: validate and normalize what a client sent before storing it. */
export function prepareMessages(input: readonly unknown[]): PreparedMessages {
  const raw = JSON.stringify(input);
  // Cheap guard before doing any real work on a huge payload.
  if (raw.length > MAX_THREAD_BYTES * 4) throw new ChatTooLargeError();
  const parsed = parseStoredMessages(raw);
  if (parsed.length === 0) throw new EmptyChatError();
  const serialized = serializeMessages(parsed);
  if (byteLength(serialized) > MAX_THREAD_BYTES) throw new ChatTooLargeError();
  return { messages: JSON.parse(serialized) as unknown[], count: parsed.length, title: titleFromMessages(parsed) };
}

/** Read stored messages (from the database or the API) into the assistant's message type. */
export function readMessages(stored: unknown): CopilotMessage[] {
  return parseStoredMessages(JSON.stringify(Array.isArray(stored) ? stored : []));
}
