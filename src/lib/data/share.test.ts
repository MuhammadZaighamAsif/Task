import { describe, expect, it } from "vitest";
import { isShareToken, newShareToken, pageCount, parsePage, sharePath } from "./share";

describe("share tokens", () => {
  it("makes long, url-safe, different tokens", () => {
    const a = newShareToken();
    const b = newShareToken();
    expect(a).toHaveLength(32);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a).not.toBe(b);
    expect(isShareToken(a)).toBe(true);
  });

  it("rejects anything that cannot be one of our tokens", () => {
    expect(isShareToken("short")).toBe(false);
    expect(isShareToken("a".repeat(65))).toBe(false);
    expect(isShareToken("../../etc/passwd".padEnd(30, "a"))).toBe(false);
    expect(isShareToken("a b".padEnd(30, "a"))).toBe(false);
    expect(isShareToken(undefined)).toBe(false);
    expect(isShareToken(12345)).toBe(false);
  });

  it("builds the page path", () => {
    expect(sharePath("abc")).toBe("/s/abc");
  });
});

describe("paging", () => {
  it("counts pages, at least one", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(100)).toBe(1);
    expect(pageCount(101)).toBe(2);
  });

  it("clamps the page number", () => {
    expect(parsePage(undefined, 5)).toBe(1);
    expect(parsePage("3", 5)).toBe(3);
    expect(parsePage("99", 5)).toBe(5);
    expect(parsePage("0", 5)).toBe(1);
    expect(parsePage("-2", 5)).toBe(1);
    expect(parsePage("abc", 5)).toBe(1);
    expect(parsePage(["2", "4"], 5)).toBe(2);
  });
});
