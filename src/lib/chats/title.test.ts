import { describe, expect, it } from "vitest";
import { DEFAULT_TITLE, MAX_TITLE_LENGTH, normalizeTitle, titleFromMessages, titleFromText } from "./title";

describe("titleFromText", () => {
  it("sentence-cases and collapses whitespace", () => {
    expect(titleFromText("  show me   unpaid\ninvoices ")).toBe("Show me unpaid invoices");
  });

  it("cuts long text at a word with an ellipsis", () => {
    const title = titleFromText("how many customers in the northern region have an overdue balance greater than one thousand dollars");
    expect(title.length).toBeLessThanOrEqual(61);
    expect(title.endsWith("…")).toBe(true);
    expect(title).toBe("How many customers in the northern region have an overdue…");
  });

  it("hard-cuts a single very long word", () => {
    const title = titleFromText("a".repeat(200));
    expect(title).toBe(`A${"a".repeat(59)}…`);
  });

  it("falls back for empty text", () => {
    expect(titleFromText("   ")).toBe(DEFAULT_TITLE);
  });
});

describe("titleFromMessages", () => {
  it("uses the first user message", () => {
    expect(
      titleFromMessages([
        { role: "assistant", content: "Hi" },
        { role: "user", content: "total sales by month" },
        { role: "user", content: "second" },
      ]),
    ).toBe("Total sales by month");
  });

  it("falls back when there is no user message", () => {
    expect(titleFromMessages([{ role: "assistant", content: "Hi" }])).toBe(DEFAULT_TITLE);
  });
});

describe("normalizeTitle", () => {
  it("trims and rejects blanks", () => {
    expect(normalizeTitle("  My  chat ")).toBe("My chat");
    expect(normalizeTitle("   ")).toBeNull();
  });

  it("caps at the database limit", () => {
    const title = normalizeTitle("x".repeat(300));
    expect(title).not.toBeNull();
    expect(title!.length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
  });
});
