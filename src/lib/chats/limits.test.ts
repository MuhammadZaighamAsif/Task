import { describe, expect, it } from "vitest";
import { CHAT_RETENTION, atRetentionLimit, chatRetention, threadsToPrune } from "./limits";

const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString();
const thread = (id: string, minute: number) => ({ id, updatedAt: at(minute) });

describe("chat retention", () => {
  it("keeps 5 for free and 100 for pro", () => {
    expect(CHAT_RETENTION).toEqual({ free: 5, pro: 100 });
    expect(chatRetention("free")).toBe(5);
    expect(chatRetention("pro")).toBe(100);
  });

  it("knows when a context is full", () => {
    expect(atRetentionLimit(4, "free")).toBe(false);
    expect(atRetentionLimit(5, "free")).toBe(true);
    expect(atRetentionLimit(5, "pro")).toBe(false);
    expect(atRetentionLimit(100, "pro")).toBe(true);
  });
});

describe("threadsToPrune", () => {
  it("deletes nothing at or under the limit", () => {
    expect(threadsToPrune([thread("a", 1), thread("b", 2)], 5)).toEqual([]);
    expect(threadsToPrune([1, 2, 3, 4, 5].map((n) => thread(`t${n}`, n)), 5)).toEqual([]);
  });

  it("deletes the oldest beyond the limit", () => {
    const threads = [thread("t3", 3), thread("t1", 1), thread("t6", 6), thread("t2", 2), thread("t5", 5), thread("t4", 4)];
    expect(threadsToPrune(threads, 5)).toEqual(["t1"]);
    expect(threadsToPrune(threads, 3)).toEqual(["t3", "t2", "t1"]);
  });

  it("never prunes the thread that was just saved, even with an older timestamp", () => {
    const threads = [thread("new", 0), thread("a", 1), thread("b", 2)];
    expect(threadsToPrune(threads, 2, "new")).toEqual(["a"]);
    expect(threadsToPrune(threads, 1, "new")).toEqual(["b", "a"]);
  });

  it("always keeps at least one", () => {
    expect(threadsToPrune([thread("a", 1), thread("b", 2)], 0)).toEqual(["a"]);
  });

  it("does not mutate its input", () => {
    const threads = [thread("a", 2), thread("b", 1)];
    threadsToPrune(threads, 1);
    expect(threads.map((t) => t.id)).toEqual(["a", "b"]);
  });
});
