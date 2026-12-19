import { describe, expect, it } from "vitest";
import type { Column, DataRow } from "@/lib/data/types";
import { AUTO_MAX_WIDTH, AUTO_MIN_WIDTH, autoColumnWidths } from "./column-widths";

const columns: Column[] = [
  { key: "id", label: "ID", type: "text" },
  { key: "note", label: "Note", type: "text" },
  { key: "qty", label: "Quantity", type: "number" },
];
const row = (n: number, note: string): DataRow => ({ id: String(n), position: n, data: { id: `A${n}`, note, qty: n }, updatedAt: "" });

describe("autoColumnWidths", () => {
  it("keeps short columns narrow and gives long text more room", () => {
    const widths = autoColumnWidths(columns, [row(1, "x".repeat(30)), row(2, "short")]);
    expect(widths.id).toBeLessThan(widths.note);
    expect(widths.id).toBeGreaterThanOrEqual(AUTO_MIN_WIDTH);
  });
  it("caps very long text", () => {
    expect(autoColumnWidths(columns, [row(1, "y".repeat(500))]).note).toBe(AUTO_MAX_WIDTH);
  });
  it("sizes an empty sheet from the column names", () => {
    const widths = autoColumnWidths(columns, []);
    expect(widths.qty).toBeGreaterThan(widths.id);
  });
});
