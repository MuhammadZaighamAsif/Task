import { describe, expect, it } from "vitest";
import type { Column, DataRow } from "@/lib/data/types";
import { summarizeRange } from "./range-summary";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "amount", label: "Amount", type: "currency" },
  { key: "qty", label: "Qty", type: "number" },
];
const row = (data: Record<string, string | number | null>) => ({ id: "x", position: 0, data, updatedAt: "" }) as unknown as DataRow;
const rows = [row({ name: "A", amount: 0.1, qty: 2 }), row({ name: "B", amount: 0.2, qty: null }), row({ name: "7", amount: "n/a" as never, qty: 4 })];

describe("summarizeRange", () => {
  it("adds up only real numbers in number and currency columns", () => {
    expect(summarizeRange({ r1: 0, c1: 0, r2: 2, c2: 2 }, rows, columns)).toEqual({ count: 4, sum: 6.3, average: 1.575, min: 0.1, max: 4 });
  });

  it("ignores text columns, text that looks like a number, and empty cells", () => {
    expect(summarizeRange({ r1: 0, c1: 0, r2: 2, c2: 0 }, rows, columns)).toBeNull();
    expect(summarizeRange({ r1: 2, c1: 1, r2: 2, c2: 1 }, rows, columns)).toBeNull();
  });

  it("stays inside the table when the block reaches past its edge", () => {
    expect(summarizeRange({ r1: 1, c1: 1, r2: 50, c2: 9 }, rows, columns)).toMatchObject({ count: 2, sum: 4.2 });
  });

  it("gives nothing for an empty table", () => {
    expect(summarizeRange({ r1: 0, c1: 0, r2: 0, c2: 0 }, [], columns)).toBeNull();
  });
});
