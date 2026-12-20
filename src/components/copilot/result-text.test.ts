import { describe, expect, it } from "vitest";
import type { Column, DataRow, QueryResult } from "@/lib/data/types";
import { formatValueResult, resultToText } from "./result-text";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "amount", label: "Amount", type: "currency", currency: "USD" },
];
const row = (id: string, name: string, amount: number) => ({ id, position: 0, data: { name, amount } }) as unknown as DataRow;

describe("resultToText", () => {
  it("writes money for a measured currency column and a plain number for a count", () => {
    const sum: QueryResult = { kind: "value", label: "Total Amount", value: 2314.25, valueColumn: { label: "Amount", type: "currency", currency: "USD" } };
    expect(formatValueResult(sum)).toBe("$2,314.25");
    expect(resultToText(sum)).toBe("Total Amount: $2,314.25");
    expect(formatValueResult({ kind: "value", label: "Number of rows", value: 1200 })).toBe("1,200");
    expect(formatValueResult({ kind: "value", label: "Average", value: null })).toBe("—");
  });

  it("copies rows as tab-separated cells with a header, and flattens tabs and line breaks", () => {
    const rows: QueryResult = { kind: "rows", total: 2, columns, rows: [row("1", "Ada\tLovelace", 10), row("2", "Line\nBreak", 5.5)] };
    const lines = resultToText(rows).split("\n");
    expect(lines).toEqual(["Name\tAmount", "Ada Lovelace\t$10.00", "Line Break\t$5.50"]);
  });

  it("copies a breakdown as a two-column table under its sentence", () => {
    const groups: QueryResult = {
      kind: "groups",
      label: "Number of rows by Status",
      groups: [{ key: "Paid", value: 20 }, { key: null, value: 2 }],
      groupColumn: { label: "Status", type: "text" },
      fn: "count",
    };
    expect(resultToText(groups)).toBe("Number of rows by Status\nStatus\tRows\nPaid\t20\n(empty)\t2");
  });

  it("says so when nothing matched", () => {
    expect(resultToText({ kind: "rows", total: 0, columns, rows: [] })).toBe("No rows match.");
  });
});
