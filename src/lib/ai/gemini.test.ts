import { ApiError } from "@google/genai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyError, generate, readResponse } from "./gemini";

afterEach(() => {
  vi.unstubAllEnvs();
});

function kind(result: ReturnType<typeof classifyError>): string {
  return result.ok ? "ok" : result.kind;
}

describe("classifyError", () => {
  it("classifies rate limits and quota", () => {
    expect(kind(classifyError(new ApiError({ message: "Too many requests", status: 429 })))).toBe("quota");
    expect(kind(classifyError(new Error("RESOURCE_EXHAUSTED: quota exceeded")))).toBe("quota");
  });

  it("classifies a missing model", () => {
    expect(kind(classifyError(new ApiError({ message: "models/foo is not found", status: 404 })))).toBe("model");
    expect(kind(classifyError(new Error("model gemini-x is not supported for generateContent")))).toBe("model");
  });

  it("classifies timeouts and aborts", () => {
    const abort = new Error("aborted");
    abort.name = "AbortError";
    expect(kind(classifyError(abort))).toBe("timeout");
    expect(kind(classifyError(new Error("request timed out")))).toBe("timeout");
  });

  it("classifies safety blocks", () => {
    expect(kind(classifyError(new Error("Response was blocked due to SAFETY")))).toBe("safety");
  });

  it("falls back to other and never leaks the raw message", () => {
    const result = classifyError(new ApiError({ message: "API key AIzaSyFAKEFAKEFAKEFAKEFAKEFAKE1234 invalid", status: 400 }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.kind).toBe("other");
      expect(result.message).not.toContain("AIza");
    }
    expect(kind(classifyError("weird"))).toBe("other");
  });
});

describe("readResponse", () => {
  it("returns trimmed text", () => {
    expect(readResponse({ text: "  hello  ", candidates: [{ finishReason: "STOP" }] })).toEqual({ ok: true, text: "hello" });
  });

  it("flags blocked prompts and safety finishes", () => {
    expect(kind(readResponse({ promptFeedback: { blockReason: "SAFETY" } }))).toBe("safety");
    expect(kind(readResponse({ text: "x", candidates: [{ finishReason: "PROHIBITED_CONTENT" }] }))).toBe("safety");
  });

  it("treats empty and truncated output as failures", () => {
    expect(kind(readResponse({ text: "", candidates: [{ finishReason: "STOP" }] }))).toBe("other");
    expect(kind(readResponse({ text: "partial", candidates: [{ finishReason: "MAX_TOKENS" }] }))).toBe("other");
  });
});

describe("generate", () => {
  it("returns a typed failure instead of throwing when no key is set", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const result = await generate({
      system: "s",
      turns: [{ role: "user", text: "hi" }],
      temperature: 0.5,
      maxOutputTokens: 10,
      timeoutMs: 1000,
    });
    expect(result.ok).toBe(false);
  });
});
