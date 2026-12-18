import { describe, expect, it } from "vitest";
import { runQuery } from "@/lib/data/engine";
import { capResult, renderQueryReply } from "@/lib/ai/data-copilot";
import type { Column, DataRow } from "@/lib/data/types";
import { parseReply } from "./api";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "status", label: "Status", type: "text" },
  { key: "amount", label: "Amount", type: "number" },
  { key: "due", label: "Due", type: "date" },
];
const rows = [
  { id: "1", position: 1, data: { name: "A", status: "Paid", amount: 10, due: "2026-01-02" } },
  { id: "2", position: 2, data: { name: "B", status: "Overdue", amount: 20, due: "2026-02-02" } },
] as unknown as DataRow[];

describe("multi-part reply survives the JSON round trip", () => {
  it("keeps every part", () => {
    const plans = [
      { filters: [], match: "all" as const, aggregate: { fn: "count" as const } },
      { filters: [], match: "all" as const, aggregate: { fn: "sum" as const, column: "amount", groupBy: "status" } },
      { filters: [], match: "all" as const, aggregate: { fn: "count" as const, column: "due", groupBy: "due", bucket: "month" as const } },
      { filters: [], match: "all" as const, limit: 5 },
      { filters: [{ column: "status", op: "eq" as const, value: "x" }], match: "all" as const },
    ];
    const parts = plans.map((p) => {
      const result = runQuery(rows, columns, p as never);
      return { text: renderQueryReply("", result), result: capResult(result) };
    });
    const body = JSON.parse(JSON.stringify({ reply: "Here are your 5 answers.", parts, usage: { used: 1, max: 15 } }));
    const reply = parseReply(body);
    expect(reply?.parts?.length).toBe(5);
  });
});
