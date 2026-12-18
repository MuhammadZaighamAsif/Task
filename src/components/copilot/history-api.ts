import type { ChatThread, ChatThreadSummary } from "@/lib/chats/types";

/**
 * Client for /api/chats. Any failure (table missing, offline, 5xx) throws a
 * HistoryError: the assistant treats history as optional and never shows these.
 */
export class HistoryError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`chat history request failed (${status})`);
    this.name = "HistoryError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isThreadSummary(value: unknown): value is ChatThreadSummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.updatedAt === "string" &&
    typeof value.messageCount === "number"
  );
}

async function call(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new HistoryError(0);
  }
  if (!res.ok) throw new HistoryError(res.status);
  try {
    const body: unknown = await res.json();
    return isRecord(body) ? body : {};
  } catch {
    return {};
  }
}

const JSON_HEADERS = { "Content-Type": "application/json" };

export async function fetchThreads(datasetId: string | null, signal?: AbortSignal): Promise<ChatThreadSummary[]> {
  const query = datasetId ? `?datasetId=${encodeURIComponent(datasetId)}` : "";
  const body = await call(`/api/chats${query}`, { signal });
  if (!Array.isArray(body.threads)) throw new HistoryError(500);
  return body.threads.filter(isThreadSummary);
}

export async function fetchThread(id: string): Promise<ChatThread> {
  const body = await call(`/api/chats/${encodeURIComponent(id)}`);
  const thread = body.thread;
  if (!isThreadSummary(thread) || !Array.isArray((thread as Record<string, unknown>).messages)) throw new HistoryError(500);
  return thread as ChatThread;
}

export async function createThread(datasetId: string | null, messages: unknown[]): Promise<ChatThreadSummary> {
  const body = await call("/api/chats", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ datasetId, messages }),
  });
  if (!isThreadSummary(body.thread)) throw new HistoryError(500);
  return body.thread;
}

export async function saveThread(id: string, patch: { messages?: unknown[]; title?: string }): Promise<ChatThreadSummary> {
  const body = await call(`/api/chats/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify(patch),
  });
  if (!isThreadSummary(body.thread)) throw new HistoryError(500);
  return body.thread;
}

export async function removeThread(id: string): Promise<void> {
  await call(`/api/chats/${encodeURIComponent(id)}`, { method: "DELETE" });
}
