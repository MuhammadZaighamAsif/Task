import { describe, expect, it } from "vitest";
import { isSlug, slugify, uniqueSlug } from "./slug";

describe("slugify", () => {
  it("makes readable lower-case names", () => {
    expect(slugify("Customers & invoices")).toBe("customers-and-invoices");
    expect(slugify("shop-orders")).toBe("shop-orders");
    expect(slugify("  reflex metrics  ")).toBe("reflex-metrics");
    expect(slugify("Q1 2026 Sales (final).xlsx")).toBe("q1-2026-sales-final-xlsx");
  });

  it("drops accents and symbols", () => {
    expect(slugify("Café Menü")).toBe("cafe-menu");
    expect(slugify("***")).toBe("spreadsheet");
  });

  it("falls back for names with no Latin letters or digits", () => {
    expect(slugify("فہرست")).toBe("spreadsheet");
    expect(slugify("")).toBe("spreadsheet");
  });

  it("keeps slugs short and never ends on a hyphen", () => {
    const long = slugify("word ".repeat(40));
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith("-")).toBe(false);
  });

  it("never produces something that looks like an id", () => {
    const id = "f0049a4d-4de7-469e-805b-b217b75146bb";
    expect(slugify(id)).toBe(`${id}-sheet`);
    expect(isSlug(slugify(id))).toBe(true);
  });
});

describe("uniqueSlug", () => {
  it("returns the base when it is free", () => {
    expect(uniqueSlug("sales", new Set())).toBe("sales");
    expect(uniqueSlug("sales", new Set(["other"]))).toBe("sales");
  });

  it("numbers the duplicates", () => {
    expect(uniqueSlug("sales", new Set(["sales"]))).toBe("sales-2");
    expect(uniqueSlug("sales", new Set(["sales", "sales-2", "sales-3"]))).toBe("sales-4");
  });
});

describe("isSlug", () => {
  it("accepts slugs and rejects ids and junk", () => {
    expect(isSlug("customers-and-invoices")).toBe(true);
    expect(isSlug("a")).toBe(true);
    expect(isSlug("f0049a4d-4de7-469e-805b-b217b75146bb")).toBe(false);
    expect(isSlug("Has Caps")).toBe(false);
    expect(isSlug("../secret")).toBe(false);
    expect(isSlug("-leading")).toBe(false);
    expect(isSlug("double--hyphen")).toBe(false);
    expect(isSlug("")).toBe(false);
  });
});
