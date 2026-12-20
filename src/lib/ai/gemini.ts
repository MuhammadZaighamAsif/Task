import "server-only";

import { ApiError, GoogleGenAI } from "@google/genai";
import { serverEnv } from "@/lib/env";

/**
 * Thin wrapper around the Gemini SDK. It never throws: every outcome is a
 * typed result, and no raw SDK error (or key) leaves this module.
 */

export type AiErrorKind = "quota" | "overloaded" | "model" | "safety" | "timeout" | "other";

/** Failures worth retrying on another model: the request itself was fine. */
const FALLBACK_KINDS = new Set<AiErrorKind>(["quota", "overloaded", "model", "timeout"]);

/**
 * When there are fallbacks, each non-final attempt gets this share of the
 * total time budget, so a slow primary can't starve the fallback.
 */
const PRIMARY_BUDGET_SHARE = 0.55;

export type AiResult =
  | { ok: true; text: string }
  | { ok: false; kind: AiErrorKind; message: string };

export type AiTurn = { role: "user" | "model"; text: string };

export type AiRequest = {
  system: string;
  turns: AiTurn[];
  /** JSON Schema for the response. When set, the model must answer with matching JSON. */
  jsonSchema?: unknown;
  /**
   * Ask for JSON output without enforcing a schema during decoding. Use for
   * large schemas: Gemini rejects complex ones ("too many states"), so the
   * caller describes the shape in the prompt and validates the result itself.
   */
  json?: boolean;
  temperature: number;
  maxOutputTokens: number;
  timeoutMs: number;
  /**
   * Tokens the model may spend "thinking" before it answers. 0 turns thinking off, which is much faster
   * for simple structured picks (about 2 seconds instead of 15). Leave unset for the model's default.
   */
  thinkingBudget?: number;
};

const SAFETY_FINISH_REASONS = new Set([
  "SAFETY",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "IMAGE_SAFETY",
  "MODEL_ARMOR",
]);

function fail(kind: AiErrorKind, message: string): AiResult {
  return { ok: false, kind, message };
}

function redact(text: string): string {
  const key = serverEnv.geminiApiKey();
  const scrubbed = key ? text.split(key).join("[redacted]") : text;
  return scrubbed.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]").slice(0, 240);
}

function errorDetails(error: unknown): { status: number | null; message: string; aborted: boolean } {
  const aborted =
    error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
  const status = error instanceof ApiError ? error.status : null;
  const message = error instanceof Error ? error.message : String(error);
  return { status, message, aborted };
}

/** Map any SDK or network failure to a typed result. Exported for tests. */
export function classifyError(error: unknown): AiResult {
  const { status, message, aborted } = errorDetails(error);
  const lower = message.toLowerCase();

  if (aborted || lower.includes("timed out") || lower.includes("timeout")) {
    return fail("timeout", "The AI took too long to answer.");
  }
  if (status === 429 || lower.includes("resource_exhausted") || lower.includes("quota") || lower.includes("rate limit")) {
    return fail("quota", "The AI is rate limited or out of quota.");
  }
  if (
    status === 503 ||
    status === 502 ||
    lower.includes("unavailable") ||
    lower.includes("overloaded") ||
    lower.includes("high demand")
  ) {
    return fail("overloaded", "The AI model is overloaded right now.");
  }
  if (
    status === 404 ||
    (lower.includes("model") && (lower.includes("not found") || lower.includes("not supported") || lower.includes("is not")))
  ) {
    return fail("model", "The configured AI model is not available.");
  }
  if (lower.includes("safety") || lower.includes("blocked")) {
    return fail("safety", "The AI declined to answer that.");
  }
  return fail("other", "The AI request failed.");
}

type ResponseLike = {
  text?: string;
  promptFeedback?: { blockReason?: unknown };
  candidates?: Array<{ finishReason?: unknown }>;
};

/** Turn a model response into a result. Exported for tests. */
export function readResponse(response: ResponseLike): AiResult {
  const blocked = response.promptFeedback?.blockReason;
  if (blocked) return fail("safety", "The AI declined to answer that.");

  const finish = String(response.candidates?.[0]?.finishReason ?? "");
  if (SAFETY_FINISH_REASONS.has(finish)) return fail("safety", "The AI declined to answer that.");

  const text = response.text?.trim();
  if (!text) {
    return fail("other", finish === "MAX_TOKENS" ? "The AI ran out of room." : "The AI returned nothing.");
  }
  if (finish === "MAX_TOKENS") return fail("other", "The AI ran out of room.");
  return { ok: true, text };
}

/** Primary model first, then fallbacks, without duplicates. Exported for tests. */
export function modelChain(): string[] {
  return [...new Set([serverEnv.geminiModel(), ...serverEnv.geminiFallbackModels()])];
}

/**
 * Call Gemini, trying the primary model and then each fallback when a model is
 * overloaded, rate limited, missing or too slow. The whole chain shares
 * `request.timeoutMs`. Safety blocks and bad requests are not retried.
 */
export async function generate(request: AiRequest): Promise<AiResult> {
  const apiKey = serverEnv.geminiApiKey();
  if (!apiKey) return fail("other", "The AI is not configured.");

  const models = modelChain();
  const deadline = Date.now() + request.timeoutMs;
  let last: AiResult = fail("other", "The AI request failed.");

  for (let i = 0; i < models.length; i++) {
    const remaining = deadline - Date.now();
    if (remaining < 1_000) break;
    const isLast = i === models.length - 1;
    const budget = isLast ? remaining : Math.min(remaining, Math.floor(request.timeoutMs * PRIMARY_BUDGET_SHARE));

    last = await attempt(apiKey, models[i], request, budget);
    if (last.ok) {
      if (i > 0) console.info(`[gemini] served by fallback model ${models[i]}`);
      return last;
    }
    if (!FALLBACK_KINDS.has(last.kind)) return last;
  }
  return last;
}

async function attempt(apiKey: string, model: string, request: AiRequest, timeoutMs: number): Promise<AiResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const ai = new GoogleGenAI({ apiKey });
    const call = ai.models.generateContent({
      model,
      contents: request.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      config: {
        systemInstruction: request.system,
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        abortSignal: controller.signal,
        ...(request.thinkingBudget !== undefined ? { thinkingConfig: { thinkingBudget: request.thinkingBudget } } : {}),
        ...(request.jsonSchema
          ? { responseMimeType: "application/json", responseJsonSchema: request.jsonSchema }
          : request.json
            ? { responseMimeType: "application/json" }
            : {}),
      },
    });
    const timeout = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => {
        const err = new Error("timed out");
        err.name = "TimeoutError";
        reject(err);
      });
    });
    // Whichever loses the race must not become an unhandled rejection.
    call.catch(() => undefined);
    const response = await Promise.race([call, timeout]);
    return readResponse(response);
  } catch (error) {
    const result = classifyError(error);
    const { status, message } = errorDetails(error);
    if (!result.ok) console.error(`[gemini] ${model} ${result.kind} status=${status ?? "n/a"} ${redact(message)}`);
    return result;
  } finally {
    clearTimeout(timer);
  }
}
