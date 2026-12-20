import { describe, expect, it } from "vitest";
import { compact, firstParam, queryString, shortDate, timeAgo, unixDateTime, whole } from "./format";

const NOW = new Date("2026-12-20T12:00:00Z");

describe("timeAgo", () => {
  it.each([
    ["2026-12-20T11:59:50Z", "just now"],
    ["2026-12-20T11:30:00Z", "30 min ago"],
    ["2026-12-20T07:00:00Z", "5 h ago"],
    ["2026-12-15T12:00:00Z", "5 d ago"],
    ["2026-09-20T12:00:00Z", "3 mo ago"],
    ["2024-12-20T12:00:00Z", "2 y ago"],
  ])("%s is %s", (iso, expected) => expect(timeAgo(iso, NOW)).toBe(expected));
  it("handles missing and invalid values", () => {
    expect(timeAgo(null, NOW)).toBe("never");
    expect(timeAgo("nope", NOW)).toBe("unknown");
  });
});

describe("dates and numbers", () => {
  it("formats in UTC", () => {
    expect(shortDate("2026-12-20T23:30:00Z")).toBe("Dec 20, 2026");
    expect(shortDate(null)).toBe("—");
    expect(unixDateTime(1_766_232_300)).toMatch(/Dec 20, .* UTC$/);
    expect(unixDateTime(null)).toBe("—");
  });
  it("shortens and groups numbers", () => {
    expect(compact(1234)).toBe("1.2K");
    expect(whole(1234567)).toBe("1,234,567");
  });
});

describe("query helpers", () => {
  it("builds a query string without empty values", () => {
    expect(queryString({ q: "ada", plan: "", page: 2, x: undefined })).toBe("?q=ada&page=2");
    expect(queryString({})).toBe("");
  });
  it("reads the first value, trimmed and capped", () => {
    expect(firstParam(["  a  ", "b"])).toBe("a");
    expect(firstParam(undefined)).toBe("");
    expect(firstParam("x".repeat(500), 10)).toHaveLength(10);
  });
});
