import { describe, expect, it } from "vitest";
import type { Column, DataRow } from "@/lib/data/types";
import { planFillDown } from "./fill-plan";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "qty", label: "Qty", type: "number" },
  { key: "done", label: "Done", type: "boolean" },
];

function row(id: string, name: string | null, qty: number | null, done: boolean | null = null): DataRow {
  return { id, position: 0, data: { name, qty, done }, updatedAt: "" };
}

const rows = [row("a", "Ayesha", 5, true), row("b", "Bilal", 7), row("c", null, null), row("d", "Dawood", 9, false)];

const range = (r1: number, c1: number, r2: number, c2: number) => ({ r1, c1, r2, c2 });

describe("planFillDown", () => {
  it("copies the top row of the selection into the rows below it, column by column", () => {
    const edits = planFillDown(range(0, 0, 2, 1), rows, columns);
    expect(edits.map((e) => [e.rowIndex, e.column.key, e.value])).toEqual([
      [1, "name", "Ayesha"],
      [2, "name", "Ayesha"],
      [1, "qty", 5],
      [2, "qty", 5],
    ]);
  });

  it("fills with an empty top cell too (it clears the cells below)", () => {
    const edits = planFillDown(range(2, 0, 3, 0), rows, columns);
    expect(edits).toEqual([{ rowIndex: 3, column: columns[0], value: null }]);
  });

  it("with one cell selected, copies the cell above into it", () => {
    const edits = planFillDown(range(1, 2, 1, 2), rows, columns);
    expect(edits).toEqual([{ rowIndex: 1, column: columns[2], value: true }]);
  });

  it("does nothing for one cell in the first row (nothing above it)", () => {
    expect(planFillDown(range(0, 0, 0, 2), rows, columns)).toEqual([]);
  });

  it("leaves cells that already hold the value alone", () => {
    const same = [row("a", "X", 1), row("b", "X", 2)];
    expect(planFillDown(range(0, 0, 1, 1), same, columns).map((e) => e.column.key)).toEqual(["qty"]);
  });

  it("never fills the empty 'add a row' line below the table", () => {
    const edits = planFillDown(range(2, 0, 6, 0), rows, columns);
    expect(edits.map((e) => e.rowIndex)).toEqual([3]);
    expect(planFillDown(range(4, 0, 5, 0), rows, columns)).toEqual([]);
    expect(planFillDown(range(3, 0, 4, 0), rows, columns)).toEqual([]);
  });

  it("stays inside the columns that exist", () => {
    const edits = planFillDown(range(0, 2, 1, 9), rows, columns);
    expect(edits.map((e) => e.column.key)).toEqual(["done"]);
  });
});
