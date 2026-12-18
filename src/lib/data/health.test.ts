import { describe, expect, it } from "vitest";
import { runHealthCheck, scoreIssues } from "./health";
import type { CellValue, Column, DataRow } from "./types";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "email", label: "Email", type: "email" },
  { key: "phone", label: "Phone", type: "phone" },
  { key: "amount", label: "Amount", type: "currency" },
  { key: "status", label: "Status", type: "text" },
];

type D = Record<string, CellValue>;
function mk(list: D[]): DataRow[] {
  return list.map((d, i) => ({ id: `id${i}`, position: i, updatedAt: "", data: { name: null, email: null, phone: null, amount: null, status: null, ...d } }));
}
function clean(i: number): D {
  return { name: `Person ${String.fromCharCode(65 + (i % 26))}${i}`, email: `p${i}@x.com`, phone: `+92 300 ${1000000 + i * 37}`, amount: 100 + i, status: i % 2 ? "Paid" : "Unpaid" };
}
const base = Array.from({ length: 12 }, (_, i) => clean(i));
const run = (extra: D[], mutate?: (d: D[]) => void) => {
  const data = [...base.map((d) => ({ ...d })), ...extra];
  mutate?.(data);
  return runHealthCheck({ datasetId: "ds", columns, rows: mk(data), now: new Date("2026-12-18T00:00:00Z") });
};

describe("runHealthCheck", () => {
  it("reports a perfect score for clean data", () => {
    const r = run([]);
    expect(r.issues).toEqual([]);
    expect(r.score).toBe(100);
    expect(r.rowCount).toBe(12);
    expect(r.checkedAt).toBe("2026-12-18T00:00:00.000Z");
  });

  it("finds exact duplicates and offers to remove all but the first", () => {
    const r = run([], (d) => d.push({ ...d[3] }, { ...d[3] }));
    const issue = r.issues.find((i) => i.id === "duplicate:exact");
    expect(issue).toBeDefined();
    expect(issue?.severity).toBe("high");
    expect(issue?.message).toContain("2 rows are exact copies");
    expect(issue?.fixLabel).toBe("Remove 2 duplicate rows (keep the first)");
    expect(issue?.rowIds).toEqual(["id3", "id12", "id13"]);
    expect(issue?.fix).toMatchObject({ kind: "delete", where: { filters: [{ column: "__id", op: "in", value: ["id12", "id13"] }] } });
  });

  it("finds rows sharing an email or phone (but not exact copies twice)", () => {
    const r = run([], (d) => {
      d[5].email = d[1].email;
      d[7].phone = d[2].phone;
    });
    const email = r.issues.find((i) => i.column === "email" && i.kind === "duplicate");
    expect(email?.message).toContain("2 rows share the email p1@x.com");
    expect(email?.rowIds.sort()).toEqual(["id1", "id5"]);
    expect(email?.fix).toBeNull();
    expect(r.issues.some((i) => i.column === "phone" && i.kind === "duplicate")).toBe(true);
    const exact = run([], (d) => d.push({ ...d[1] }));
    expect(exact.issues.filter((i) => i.kind === "duplicate").map((i) => i.id)).toEqual(["duplicate:exact"]);
  });

  it("flags missing values only in mostly-filled columns", () => {
    const r = run([], (d) => {
      d[2].email = null;
      for (let i = 0; i < 12; i += 1) if (i % 2) d[i].phone = null; // 50% missing: not flagged
    });
    const missing = r.issues.filter((i) => i.kind === "missing");
    expect(missing.map((i) => i.column)).toEqual(["email"]);
    expect(missing[0].message).toContain("1 row has no Email");
    expect(missing[0].rowIds).toEqual(["id2"]);
  });

  it("flags invalid emails and values that failed type coercion", () => {
    const r = run([], (d) => {
      d[4].email = "sara.at.x.com";
      d[6].amount = "N/A";
    });
    const email = r.issues.find((i) => i.id === "format:email");
    expect(email?.message).toContain('"sara.at.x.com"');
    const amount = r.issues.find((i) => i.id === "format:amount");
    expect(amount?.message).toContain("1 value in Amount doesn't look like an amount");
  });

  it("finds inconsistent capitalisation and offers to standardise", () => {
    const r = run([], (d) => {
      d[0].status = "paid";
      d[2].status = "PAID";
      d[3].status = "Paid";
      d[5].status = "Paid";
    });
    const issue = r.issues.find((i) => i.id.startsWith("format:status:case"));
    expect(issue).toBeDefined();
    expect(issue?.fixLabel).toBe('Standardise to "Paid"');
    expect(issue?.fix).toMatchObject({ kind: "update", set: { status: "Paid" } });
    expect(issue?.rowIds).toEqual(expect.arrayContaining(["id0", "id2"]));
    expect(issue?.rowIds).not.toContain("id3");
  });

  it("does not treat free text columns as categories", () => {
    const r = run([], (d) => {
      d[0].name = "ali";
      d[1].name = "Ali";
    });
    expect(r.issues.some((i) => i.id.includes(":case:"))).toBe(false);
  });

  it("finds leading/trailing spaces with a trim fix", () => {
    const r = run([], (d) => {
      d[1].name = "  Zed ";
    });
    const issue = r.issues.find((i) => i.kind === "whitespace");
    expect(issue?.fixLabel).toBe("Trim extra spaces");
    expect(issue?.fix).toMatchObject({ kind: "update", set: { name: "Zed" }, where: { filters: [{ column: "__id", value: ["id1"] }] } });
    expect(issue?.severity).toBe("low");
  });

  it("flags numeric outliers (beyond Q3 + 3xIQR) as low severity", () => {
    const r = run([], (d) => {
      d[11].amount = 90000;
    });
    const issue = r.issues.find((i) => i.kind === "outlier");
    expect(issue?.severity).toBe("low");
    expect(issue?.rowIds).toEqual(["id11"]);
    expect(issue?.message).toContain("90,000");
    expect(run([], (d) => { d[11].amount = 120; }).issues.some((i) => i.kind === "outlier")).toBe(false);
  });

  it("scores between 0 and 100, worse with more problems, and floors at 0", () => {
    const one = run([], (d) => d.push({ ...d[0] }));
    expect(one.score).toBeLessThan(100);
    const many = Array.from({ length: 30 }, (_, i) => ({ ...clean(i), status: i % 3 ? "paid" : "PAID" }));
    const rows = mk(many).flatMap((r) => [r, { ...r, id: `${r.id}x`, position: r.position + 100 }]);
    const bad = runHealthCheck({ datasetId: "d", columns, rows });
    expect(bad.score).toBeGreaterThanOrEqual(0);
    expect(bad.score).toBeLessThan(one.score);
    expect(scoreIssues(Array.from({ length: 200 }, () => one.issues[0]), 10)).toBe(0);
    expect(scoreIssues([], 0)).toBe(100);
  });

  it("orders issues by severity", () => {
    const r = run([], (d) => {
      d[11].amount = 90000;
      d.push({ ...d[0] });
    });
    expect(r.issues[0].severity).toBe("high");
    expect(r.issues.at(-1)?.severity).toBe("low");
  });
});
