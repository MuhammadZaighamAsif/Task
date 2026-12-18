import { describe, expect, it } from "vitest";
import { runHealthCheck } from "@/lib/data/health";
import type { Column, DataRow, RowData } from "@/lib/data/types";
import { MAX_EXAMPLES_TOTAL, maskValue, summarizeReport } from "./summary";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "email", label: "Email", type: "email" },
  { key: "status", label: "Status", type: "text" },
];

function makeRows(data: RowData[]): DataRow[] {
  return data.map((d, i) => ({ id: `r${i}`, position: i, data: d, updatedAt: "" }));
}

function summarize(data: RowData[]) {
  const rows = makeRows(data);
  const report = runHealthCheck({ datasetId: "t", columns, rows });
  return { report, result: summarizeReport({ report, columns, rows, rowsInFile: rows.length, truncated: false, maxRows: 2000 }) };
}

const base: RowData[] = [
  { name: "Ada", email: "ada@example.com", status: "Paid" },
  { name: "Bob", email: "bob@example.com", status: "Paid" },
  { name: "Cy", email: "cy@example.com", status: "Unpaid" },
  { name: "Di", email: "di@example.com", status: "Unpaid" },
  { name: "Ed", email: "ed@example.com", status: "paid" },
  { name: "Flo", email: "flo@example.com", status: "Paid" },
];

describe("maskValue", () => {
  it("masks emails, phones and urls but keeps plain values", () => {
    expect(maskValue("jane.doe@gmail.com", "email")).toBe("j***@gmail.com");
    expect(maskValue("not-an-email", "email")).toBe("n***");
    expect(maskValue("+1 (555) 010-1234", "phone")).toBe("•••34");
    expect(maskValue("https://shop.example.com/a?token=secret", "url")).toBe("shop.example.com");
    expect(maskValue(1234.5, "number")).toBe("1,234.5");
    expect(maskValue("Paid", "text")).toBe("Paid");
    expect(maskValue("x".repeat(100), "text").length).toBe(24);
    expect(maskValue(null, "text")).toBe("");
  });
});

describe("summarizeReport", () => {
  it("reports a clean sheet with no categories", () => {
    const { result } = summarize(base.map((r, i) => ({ ...r, status: i % 2 ? "Paid" : "Paid", name: `P${i}`, email: `p${i}@example.com` })));
    expect(result.issueCount).toBe(0);
    expect(result.categories).toEqual([]);
    expect(result.score).toBe(100);
  });

  it("groups issues by category with counts, row numbers and masked examples", () => {
    const { result, report } = summarize([
      ...base,
      { name: "Ada", email: "ada@example.com", status: "Paid" }, // exact duplicate of row 1
      { name: "Gus ", email: "gus-at-example.com", status: "Paid" }, // trailing space + bad email
    ]);
    expect(result.score).toBe(report.score);
    const kinds = result.categories.map((c) => c.kind);
    expect(kinds).toEqual(expect.arrayContaining(["duplicate", "format", "whitespace"]));

    const dup = result.categories.find((c) => c.kind === "duplicate")!;
    expect(dup.issues[0]).toMatchObject({ title: "Exact duplicate rows", column: null, examples: [], fixable: true });
    expect(dup.issues[0].rowNumbers).toEqual([1, 7]);

    const format = result.categories.find((c) => c.kind === "format")!;
    const email = format.issues.find((i) => i.column === "Email")!;
    expect(email.examples).toEqual(["g***"]);
    expect(JSON.stringify(result)).not.toContain("gus-at-example");

    const space = result.categories.find((c) => c.kind === "whitespace")!;
    expect(space.issues[0].examples).toEqual(['"Gus "']);
  });

  it("caps issues per category and examples overall", () => {
    const many: RowData[] = [];
    for (let i = 0; i < 40; i += 1) many.push({ name: `n${i}`, email: `bad${i}`, status: i % 2 ? "ok" : "Ok" });
    const { result } = summarize(many);
    const shownExamples = result.categories.flatMap((c) => c.issues).flatMap((i) => i.examples);
    expect(shownExamples.length).toBeLessThanOrEqual(MAX_EXAMPLES_TOTAL);
    for (const issue of result.categories.flatMap((c) => c.issues)) expect(issue.examples.length).toBeLessThanOrEqual(3);
    for (const c of result.categories) expect(c.issues.length + c.moreIssues).toBe(c.issueCount);
  });

  it("passes truncation info through", () => {
    const rows = makeRows(base);
    const report = runHealthCheck({ datasetId: "t", columns, rows });
    const result = summarizeReport({ report, columns, rows, rowsInFile: null, truncated: true, maxRows: 2000 });
    expect(result).toMatchObject({ truncated: true, rowsInFile: null, maxRows: 2000, rowsChecked: 6, columnCount: 3 });
  });
});
