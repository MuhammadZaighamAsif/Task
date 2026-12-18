import { describe, expect, it } from "vitest";
import { MAX_STORED_MESSAGES, parseStoredMessages, storageKey } from "./storage";

describe("parseStoredMessages", () => {
  it("returns an empty chat for missing or broken data", () => {
    expect(parseStoredMessages(null)).toEqual([]);
    expect(parseStoredMessages("")).toEqual([]);
    expect(parseStoredMessages("{not json")).toEqual([]);
    expect(parseStoredMessages('{"a":1}')).toEqual([]);
  });

  it("keeps valid messages and drops malformed ones", () => {
    const raw = JSON.stringify([
      { id: "1", role: "user", content: "Hi" },
      { id: "2", role: "system", content: "nope" },
      { id: "3", role: "assistant", content: "" },
      { role: "user", content: "no id" },
      { id: "4", role: "assistant", content: "Hello" },
    ]);
    expect(parseStoredMessages(raw).map((m) => m.id)).toEqual(["1", "4"]);
  });

  it("caps how many messages are restored", () => {
    const raw = JSON.stringify(
      Array.from({ length: MAX_STORED_MESSAGES + 10 }, (_, i) => ({ id: String(i), role: "user", content: "x" })),
    );
    const restored = parseStoredMessages(raw);
    expect(restored).toHaveLength(MAX_STORED_MESSAGES);
    expect(restored[restored.length - 1].id).toBe(String(MAX_STORED_MESSAGES + 9));
  });
});

describe("storageKey", () => {
  it("is scoped per user", () => {
    expect(storageKey("a")).not.toBe(storageKey("b"));
  });
});
