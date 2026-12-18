import type { ChatRole } from "@/lib/ai/assistant";

export type ChatMessage = { id: string; role: ChatRole; content: string };

/** Most messages kept in the on-screen conversation and in session storage. */
export const MAX_STORED_MESSAGES = 40;

const KEY_PREFIX = "assistant:conversation:v1:";

export function storageKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

export function isChatMessage(value: unknown): value is ChatMessage {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    (v.role === "user" || v.role === "assistant") &&
    typeof v.content === "string" &&
    v.content.length > 0
  );
}

/** Parse a stored conversation defensively: anything unexpected becomes an empty chat. */
export function parseStoredMessages(raw: string | null): ChatMessage[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(isChatMessage).slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

export function loadMessages(userId: string): ChatMessage[] {
  try {
    return parseStoredMessages(window.sessionStorage.getItem(storageKey(userId)));
  } catch {
    return [];
  }
}

export function saveMessages(userId: string, messages: ChatMessage[]): void {
  try {
    if (messages.length === 0) window.sessionStorage.removeItem(storageKey(userId));
    else window.sessionStorage.setItem(storageKey(userId), JSON.stringify(messages));
  } catch {
    // Storage can be unavailable (private mode, quota): the chat still works.
  }
}

let counter = 0;
export function newId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter}`;
}

/** Event used by the page-header "New chat" button to talk to the chat. */
export const NEW_CHAT_EVENT = "assistant:new-chat";
