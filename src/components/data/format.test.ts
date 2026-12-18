import { describe, expect, it } from "vitest";
import {
  cellHref,
  cellToInput,
  formatBytes,
  formatCell,
  formatRange,
  isIsoDate,
  pageCount,
  parseInput,
  pluralize,
  relativeTime,
} from "./format";

describe("formatCell", () => {
  it("leaves empty values blank", () => {
    expect(formatCell(null, "text")).toBe("");
    expect(formatCell(undefined, "number")).toBe("");
    expect(formatCell("", "date")).toBe("");
  });
  it("formats currency and numbers", () => {
    // With no known currency the app shows the plain amount rather than guessing a symbol.
    expect(formatCell(1234.5, "currency")).toBe("1,234.50");
    expect(formatCell(1234.5, "currency", "USD")).toBe("$1,234.50");
    expect(formatCell(1234567, "number")).toBe("1,234,567");
    expect(formatCell("abc", "number")).toBe("abc");
  });
  it("formats ISO dates and keeps odd ones as typed", () => {
    expect(formatCell("2026-03-05", "date")).toBe("Mar 5, 2026");
    expect(formatCell("5th of March", "date")).toBe("5th of March");
  });
  it("shows booleans as Yes/No", () => {
    expect(formatCell(true, "boolean")).toBe("Yes");
    expect(formatCell(false, "boolean")).toBe("No");
  });
  it("stringifies text-like types", () => {
    expect(formatCell("a@b.co", "email")).toBe("a@b.co");
    expect(formatCell(42, "text")).toBe("42");
  });
});

describe("isIsoDate", () => {
  it("accepts real dates only", () => {
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2023-02-29")).toBe(false);
    expect(isIsoDate("2023-13-01")).toBe(false);
    expect(isIsoDate("03/05/2026")).toBe(false);
  });
});

describe("cellHref", () => {
  it("links emails, phones and web addresses", () => {
    expect(cellHref("a@b.co", "email")).toBe("mailto:a@b.co");
    expect(cellHref("+1 (555) 010-2000", "phone")).toBe("tel:+15550102000");
    expect(cellHref("example.com", "url")).toBe("https://example.com/");
  });
  it("refuses unsafe or invalid targets", () => {
    expect(cellHref("javascript:alert(1)", "url")).toBeNull();
    expect(cellHref("not an email", "email")).toBeNull();
    expect(cellHref("12", "phone")).toBeNull();
    expect(cellHref(5, "url")).toBeNull();
    expect(cellHref("x", "text")).toBeNull();
  });
});

describe("parseInput", () => {
  it("treats blank as empty", () => {
    expect(parseInput("  ", "number")).toEqual({ ok: true, value: null });
  });
  it("parses numbers with symbols", () => {
    expect(parseInput("$1,250.50", "currency")).toEqual({ ok: true, value: 1250.5 });
    expect(parseInput("abc", "number").ok).toBe(false);
  });
  it("validates dates, booleans, emails and urls", () => {
    expect(parseInput("2026-01-02", "date")).toEqual({ ok: true, value: "2026-01-02" });
    expect(parseInput("01/02/2026", "date").ok).toBe(false);
    expect(parseInput("Yes", "boolean")).toEqual({ ok: true, value: true });
    expect(parseInput("no", "boolean")).toEqual({ ok: true, value: false });
    expect(parseInput("maybe", "boolean").ok).toBe(false);
    expect(parseInput("a@b", "email").ok).toBe(false);
    expect(parseInput("example.com", "url").ok).toBe(true);
    expect(parseInput("ftp://x.com", "url").ok).toBe(false);
  });
  it("round-trips through cellToInput", () => {
    expect(cellToInput(true, "boolean")).toBe("yes");
    expect(cellToInput(12.5, "number")).toBe("12.5");
    expect(cellToInput(null, "text")).toBe("");
  });
});

describe("relativeTime", () => {
  const now = Date.parse("2026-03-10T12:00:00Z");
  it("describes recent and older times", () => {
    expect(relativeTime("2026-03-10T11:59:50Z", now)).toBe("just now");
    expect(relativeTime("2026-03-10T11:55:00Z", now)).toBe("5 minutes ago");
    expect(relativeTime("2026-03-10T11:00:00Z", now)).toBe("1 hour ago");
    expect(relativeTime("2026-03-10T10:00:00Z", now)).toBe("2 hours ago");
    expect(relativeTime("2026-03-07T12:00:00Z", now)).toBe("3 days ago");
    expect(relativeTime("2026-01-01T00:00:00Z", now)).toBe("Jan 1, 2026");
  });
  it("is safe for bad input and future times", () => {
    expect(relativeTime("nope", now)).toBe("");
    expect(relativeTime("2026-03-10T12:05:00Z", now)).toBe("just now");
  });
});

describe("paging and counts", () => {
  it("formats the visible range", () => {
    expect(formatRange(1, 50, 312)).toBe("Showing 1–50 of 312");
    expect(formatRange(7, 50, 312)).toBe("Showing 301–312 of 312");
    expect(formatRange(1, 50, 0)).toBe("No rows");
  });
  it("counts pages and pluralizes", () => {
    expect(pageCount(0, 50)).toBe(1);
    expect(pageCount(101, 50)).toBe(3);
    expect(pluralize(1, "row")).toBe("1 row");
    expect(pluralize(1200, "row")).toBe("1,200 rows");
  });
  it("formats file sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});
