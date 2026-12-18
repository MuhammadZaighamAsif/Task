import { NextResponse } from "next/server";
import { generate } from "@/lib/ai/gemini";
import {
  AI_NOT_CONFIGURED_MESSAGE,
  assistantErrorMessage,
  buildSystemPrompt,
  buildTurns,
  createChatRequestSchema,
} from "@/lib/ai/assistant";
import { consumeUsage, getViewer, refundUsage } from "@/lib/entitlements";
import { isConfigured } from "@/lib/env";
import { LIMIT_REACHED, type LimitReachedBody } from "@/lib/plans";

export const maxDuration = 60;

const schema = createChatRequestSchema();

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return json({ error: "unauthenticated" }, 401);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ error: "invalid_request", message: "That request couldn't be read." }, 400);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return json(
      { error: "invalid_request", message: "Please send between 1 and 20 messages of up to 4,000 characters each, ending with yours." },
      400,
    );
  }
  const { messages } = parsed.data;

  let usage;
  try {
    usage = await consumeUsage(viewer, "npc_message");
  } catch {
    console.error("[assistant] usage check failed");
    return json({ error: "server_error", message: "We couldn't check your usage. Please try again." }, 500);
  }
  if (!usage.allowed) {
    const body: LimitReachedBody = { error: LIMIT_REACHED, limit: "npc_message", used: usage.used, max: usage.max };
    return json(body, 402);
  }

  if (!isConfigured.gemini()) {
    await refundUsage("npc_message");
    return json({ error: "ai_unavailable", message: AI_NOT_CONFIGURED_MESSAGE }, 503);
  }

  const result = await generate({
    system: buildSystemPrompt(),
    turns: buildTurns(messages),
    temperature: 0.7,
    maxOutputTokens: 1500,
    timeoutMs: 30_000,
  });

  if (!result.ok) {
    await refundUsage("npc_message");
    return json({ error: "ai_unavailable", message: assistantErrorMessage(result.kind) }, 503);
  }

  return json({ reply: result.text, usage: { used: usage.used, max: usage.max } }, 200);
}
