import { describe, expect, it } from "vitest";
import type { Column, DataRow, QueryResult } from "@/lib/data/types";
import { buildFollowUps } from "./follow-ups";

const columns: Column[] = [
  { key: "customer", label: "Customer", type: "text" },
  { key: "status", label: "Status", type: "text" },
  { key: "city", label: "City", type: "text" },
  { key: "amount", label: "Amount", type: "currency" },
];

const row = (i: number): DataRow => ({ id: String(i), position: i, data: { customer: `C${i}`, status: "Unpaid", city: "Lahore", amount: 10 * i }, updatedAt: "2026-01-01T00:00:00Z" }) as unknown as DataRow;

describe("buildFollowUps", () => {
  it("offers a breakdown and the rows behind a filtered total, naming the filter", () => {
    const result: QueryResult = { kind: "value", label: "Total Amount where Status is Unpaid", value: 100, matched: 4, outOf: 20 };
    const chips = buildFollowUps({ result }, columns);
    expect(chips.map((c) => c.label)).toEqual(["Break this down by Customer", "Show the rows behind this"]);
    expect(chips[0].text).toBe("Total Amount where Status is Unpaid, broken down by Customer");
    expect(chips.every((c) => c.send)).toBe(true);
  });

  it("leaves out the rows chip when the table's button can show those rows", () => {
    const where = { filters: [{ column: "status", op: "eq" as const, value: "Unpaid" }], match: "all" as const };
    const result: QueryResult = { kind: "value", label: "Total Amount where Status is Unpaid", value: 100, matched: 4, outOf: 20, where };
    expect(buildFollowUps({ result }, columns).map((c) => c.label)).toEqual(["Break this down by Customer"]);
    const oneOf: QueryResult = { ...result, where: { filters: [{ column: "status", op: "in", value: ["Unpaid", "Overdue"] }], match: "all" } };
    expect(buildFollowUps({ result: oneOf }, columns).map((c) => c.label)).toContain("Show the rows behind this");
  });

  it("never splits by a column the question already used", () => {
    const result: QueryResult = { kind: "value", label: "Number of rows where Status is Unpaid", value: 3 };
    const labels = buildFollowUps({ result }, columns).map((c) => c.text);
    expect(labels.some((t) => t.includes("by Status"))).toBe(false);
  });

  it("offers to show only the biggest group, but not for a date bucket", () => {
    const groups: QueryResult = {
      kind: "groups",
      label: "Number of rows by Status",
      groups: [{ key: "Paid", value: 9 }, { key: "Unpaid", value: 2 }],
      groupColumn: { label: "Status", type: "text" },
      fn: "count",
    };
    const chips = buildFollowUps({ result: groups }, columns);
    expect(chips[0]).toMatchObject({ label: "Show only Paid", text: 'Show the rows where Status is "Paid"' });
    expect(chips.some((c) => c.text === "Number of rows by Customer" || c.text === "Number of rows by City")).toBe(true);

    const dated: QueryResult = { ...groups, groups: [{ key: "2026-03", value: 4 }], groupColumn: { label: "Due", type: "date", bucket: "month" } };
    expect(buildFollowUps({ result: dated }, columns).some((c) => c.label.startsWith("Show only"))).toBe(false);
  });

  it("keeps quotes and long keys out of a question", () => {
    const base: QueryResult = { kind: "groups", label: "Number of rows by Customer", groups: [], groupColumn: { label: "Customer", type: "text" }, fn: "count" };
    const quoted = { ...base, groups: [{ key: 'Say "hi"', value: 1 }] } as QueryResult;
    expect(buildFollowUps({ result: quoted }, columns)[0].text).toBe('Show the rows where Customer is "Say hi"');
    const long = { ...base, groups: [{ key: "x".repeat(80), value: 1 }] } as QueryResult;
    expect(buildFollowUps({ result: long }, columns).some((c) => c.label.startsWith("Show only"))).toBe(false);
  });

  it("suggests adding up an amount for a list of rows, keeping the filter", () => {
    const rows: QueryResult = { kind: "rows", total: 5, rows: [row(1), row(2)], columns, scope: "Status is Unpaid" };
    const chips = buildFollowUps({ result: rows }, columns);
    expect(chips[0]).toMatchObject({ label: "Add up Amount", text: "Total Amount where Status is Unpaid" });
    expect(chips[1].text).toBe("Number of rows where Status is Unpaid by Customer");
  });

  it("gives nothing for one row, a comparison, or an answer without a result", () => {
    expect(buildFollowUps({ result: { kind: "rows", total: 1, rows: [row(1)], columns } }, columns)).toEqual([]);
    expect(buildFollowUps({}, columns)).toEqual([]);
    expect(buildFollowUps({ result: { kind: "value", label: "x", value: 1 } }, [])).toEqual([]);
  });

  it("uses the last answer of a multi-part reply and never more than three chips", () => {
    const first: QueryResult = { kind: "rows", total: 1, rows: [row(1)], columns };
    const last: QueryResult = { kind: "value", label: "Total Amount where Status is Unpaid", value: 5, matched: 2 };
    const chips = buildFollowUps({ parts: [{ result: first }, { result: last }] }, columns);
    expect(chips[0].text).toContain("Total Amount where Status is Unpaid");
    expect(chips.length).toBeLessThanOrEqual(3);
  });
});
