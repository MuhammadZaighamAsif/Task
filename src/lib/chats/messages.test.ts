import { describe, expect, it } from "vitest";
import type { CopilotMessage } from "@/components/copilot/storage";
import { ChatTooLargeError, EmptyChatError } from "./errors";
import { MAX_THREAD_BYTES } from "./limits";
import { byteLength, fitToThreadLimit, prepareMessages, readMessages } from "./messages";

const message = (i: number, content = `message ${i}`): CopilotMessage => ({ id: `m${i}`, role: i % 2 ? "user" : "assistant", content });

describe("prepareMessages", () => {
  it("normalizes input and derives a title", () => {
    const prepared = prepareMessages([message(1, "hello there"), message(2), { junk: true }]);
    expect(prepared.count).toBe(2);
    expect(prepared.title).toBe("Hello there");
    expect(prepared.messages).toHaveLength(2);
  });

  it("rejects empty and oversized conversations", () => {
    expect(() => prepareMessages([])).toThrow(EmptyChatError);
    expect(() => prepareMessages([message(1, "x".repeat(MAX_THREAD_BYTES + 1))])).toThrow(ChatTooLargeError);
    expect(() => prepareMessages([message(1, "x".repeat(MAX_THREAD_BYTES * 5))])).toThrow(ChatTooLargeError);
  });
});

describe("fitToThreadLimit", () => {
  it("keeps a small conversation as is", () => {
    const small = [message(1), message(2)];
    expect(fitToThreadLimit(small)).toEqual(small);
  });

  it("drops the oldest messages until it fits", () => {
    const big = "y".repeat(80_000);
    const fitted = fitToThreadLimit([message(1, big), message(2, big), message(3, big), message(4, "tail")]);
    expect(fitted).not.toBeNull();
    expect(fitted!.at(-1)?.content).toBe("tail");
    expect(fitted!.length).toBeLessThan(4);
  });

  it("gives up when a single message is too large", () => {
    expect(fitToThreadLimit([message(1, "z".repeat(MAX_THREAD_BYTES + 1))])).toBeNull();
  });
});

describe("readMessages", () => {
  it("reads stored messages defensively", () => {
    expect(readMessages([message(1), { junk: 1 }])).toHaveLength(1);
    expect(readMessages("nope")).toEqual([]);
  });

  it("counts bytes, not characters", () => {
    expect(byteLength("é")).toBe(2);
  });
});
