import { describe, expect, it } from "vitest";
import { recipeNameFrom } from "./recipes";

describe("recipeNameFrom", () => {
  it("keeps a short prompt as it is", () => {
    expect(recipeNameFrom("Total sales by month")).toBe("Total sales by month");
  });

  it("uses only the first line and tidies spaces", () => {
    expect(recipeNameFrom("  Rows   missing an email \nthen count them")).toBe("Rows missing an email");
  });

  it("shortens a long prompt at a word", () => {
    const name = recipeNameFrom("Show me the total amount of every unpaid invoice grouped by customer and sorted from highest to lowest");
    expect(name.length).toBeLessThanOrEqual(51);
    expect(name.endsWith("…")).toBe(true);
    expect(name).not.toMatch(/\s…$/);
  });

  it("never returns nothing", () => {
    expect(recipeNameFrom("   ")).toBe("Recipe");
  });
});
