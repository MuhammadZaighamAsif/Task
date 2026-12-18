import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.fn();

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = { generateContent };
    },
  };
});

const { ApiError } = await import("@google/genai");
const { classifyError, generate, modelChain } = await import("./gemini");

const request = { system: "s", turns: [{ role: "user" as const, text: "hi" }], temperature: 0.5, maxOutputTokens: 100, timeoutMs: 10_000 };
const okResponse = (text: string) => ({ text, candidates: [{ finishReason: "STOP" }] });

beforeEach(() => {
  generateContent.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODEL", "primary-model");
  vi.stubEnv("GEMINI_FALLBACK_MODELS", "fallback-a, fallback-b");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("modelChain", () => {
  it("puts the primary first and removes duplicates", () => {
    vi.stubEnv("GEMINI_FALLBACK_MODELS", "fallback-a,primary-model, fallback-a");
    expect(modelChain()).toEqual(["primary-model", "fallback-a"]);
  });
});

describe("classifyError", () => {
  it("classifies 503 high demand as overloaded", () => {
    const result = classifyError(new ApiError({ message: "This model is currently experiencing high demand.", status: 503 }));
    expect(result.ok ? "ok" : result.kind).toBe("overloaded");
  });
});

describe("generate with fallbacks", () => {
  it("uses the primary model when it answers", async () => {
    generateContent.mockResolvedValueOnce(okResponse("from primary"));
    await expect(generate(request)).resolves.toEqual({ ok: true, text: "from primary" });
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(generateContent.mock.calls[0][0].model).toBe("primary-model");
  });

  it("falls back when the primary is overloaded", async () => {
    generateContent
      .mockRejectedValueOnce(new ApiError({ message: "UNAVAILABLE: high demand", status: 503 }))
      .mockResolvedValueOnce(okResponse("from fallback"));
    await expect(generate(request)).resolves.toEqual({ ok: true, text: "from fallback" });
    expect(generateContent.mock.calls.map((c) => c[0].model)).toEqual(["primary-model", "fallback-a"]);
  });

  it("walks the whole chain and reports the last failure", async () => {
    generateContent
      .mockRejectedValueOnce(new ApiError({ message: "quota", status: 429 }))
      .mockRejectedValueOnce(new ApiError({ message: "not found", status: 404 }))
      .mockRejectedValueOnce(new ApiError({ message: "high demand", status: 503 }));
    const result = await generate(request);
    expect(result.ok ? "ok" : result.kind).toBe("overloaded");
    expect(generateContent).toHaveBeenCalledTimes(3);
  });

  it("does not retry a safety block on another model", async () => {
    generateContent.mockResolvedValueOnce({ promptFeedback: { blockReason: "SAFETY" } });
    const result = await generate(request);
    expect(result.ok ? "ok" : result.kind).toBe("safety");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("gives a slow primary only part of the budget so the fallback still runs", async () => {
    vi.useFakeTimers();
    generateContent
      .mockImplementationOnce(() => new Promise(() => undefined)) // primary hangs
      .mockResolvedValueOnce(okResponse("from fallback"));
    const pending = generate(request);
    await vi.advanceTimersByTimeAsync(5_600); // past the primary's 55% share of 10 s
    await expect(pending).resolves.toEqual({ ok: true, text: "from fallback" });
    vi.useRealTimers();
  });
});
