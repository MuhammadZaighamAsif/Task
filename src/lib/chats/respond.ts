import "server-only";

import type { NextResponse } from "next/server";
import { errorResponse, json } from "@/lib/data/http";
import { ChatsUnavailableError, ChatTooLargeError, EmptyChatError } from "./errors";

/** Friendly, safe responses for chat errors; everything else goes through the shared mapper. */
export function chatErrorResponse(e: unknown, scope: string): NextResponse {
  if (e instanceof EmptyChatError) return json({ error: "empty_chat", message: e.message }, 400);
  if (e instanceof ChatTooLargeError) return json({ error: "too_large", message: e.message }, 413);
  // The assistant keeps working without history, so this is not worth a log line per request.
  if (e instanceof ChatsUnavailableError) return json({ error: "history_unavailable", message: e.message }, 503);
  return errorResponse(e, scope);
}
