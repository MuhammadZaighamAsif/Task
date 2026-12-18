import { describe, expect, it } from "vitest";
import type { Column, DataRow, HealthIssue } from "@/lib/data/types";
import { checkFile } from "./file-check";
import { groupIssues, scoreHeadline, scoreTone } from "./health-model";
import { undoBlockedReason } from "./history-sheet";
import { usageSentence } from "./plan-usage";
import { buildRowData } from "./row-data";
import { appendRows, nextSort } from "./use-dataset-rows";

describe("checkFile", () => {
  it("accepts xlsx and csv", () => {
    expect(checkFile({ name: "Customers.XLSX", size: 1000 })).toBeNull();
    expect(checkFile({ name: "a.csv", size: 1000 })).toBeNull();
  });
  it("explains problems in plain words", () => {
    expect(checkFile({ name: "a.pdf", size: 1000 })).toMatch(/Excel/);
    expect(checkFile({ name: "a.csv", size: 0 })).toMatch(/empty/);
    expect(checkFile({ name: "a.csv", size: 6 * 1024 * 1024 })).toMatch(/5 MB/);
  });
});

describe("usageSentence", () => {
  it("shows the free upgrade hint", () => {
    expect(usageSentence({ used: 1, limit: 1, plan: "free", proLimit: 100 })).toBe("1 of 1 spreadsheet on Free · Upgrade for up to 100.");
  });
  it("has no hint on Pro", () => {
    expect(usageSentence({ used: 3, limit: 100, plan: "pro", proLimit: 100 })).toBe("3 of 100 spreadsheets on Pro");
  });
});

describe("nextSort", () => {
  it("cycles none, ascending, descending, none", () => {
    const asc = nextSort(null, "a");
    expect(asc).toEqual({ key: "a", dir: "asc" });
    const desc = nextSort(asc, "a");
    expect(desc).toEqual({ key: "a", dir: "desc" });
    expect(nextSort(desc, "a")).toBeNull();
    expect(nextSort(desc, "b")).toEqual({ key: "b", dir: "asc" });
  });
});

describe("buildRowData", () => {
  const columns: Column[] = [
    { key: "name", label: "Name", type: "text" },
    { key: "amount", label: "Amount", type: "number" },
  ];
  it("keeps filled fields and drops empty ones", () => {
    expect(buildRowData(columns, { name: "Ann", amount: "" })).toEqual({ ok: true, data: { name: "Ann" } });
  });
  it("reports per-field errors and empty forms", () => {
    expect(buildRowData(columns, { amount: "x" })).toMatchObject({ ok: false, errors: { amount: expect.any(String) } });
    expect(buildRowData(columns, {})).toMatchObject({ ok: false, empty: true });
  });
});

describe("health model", () => {
  const issue = (id: string, kind: HealthIssue["kind"], severity: HealthIssue["severity"], rows: number): HealthIssue => ({
    id,
    kind,
    severity,
    column: null,
    rowIds: Array.from({ length: rows }, (_, i) => `${id}${i}`),
    message: id,
    fix: null,
    fixLabel: null,
  });
  it("groups by kind, most severe first", () => {
    const groups = groupIssues([issue("m1", "missing", "low", 9), issue("d1", "duplicate", "medium", 2), issue("m2", "missing", "high", 1)]);
    expect(groups.map((g) => g.kind)).toEqual(["duplicate", "missing"]);
    expect(groups[1].issues.map((i) => i.id)).toEqual(["m2", "m1"]);
  });
  it("describes the score", () => {
    expect(scoreTone(95)).toBe("good");
    expect(scoreTone(60)).toBe("fair");
    expect(scoreTone(10)).toBe("poor");
    expect(scoreHeadline(100, 0)).toMatch(/healthy/);
  });
});

describe("undoBlockedReason", () => {
  const base = { id: "1", actor: "user", kind: "update", summary: "x", affected: 1, createdAt: "2026-01-01T00:00:00Z", undoneAt: null } as const;
  it("blocks only what cannot be undone", () => {
    expect(undoBlockedReason(base)).toBeNull();
    expect(undoBlockedReason({ ...base, undoneAt: "2026-01-02T00:00:00Z" })).toBe("Already undone");
    expect(undoBlockedReason({ ...base, kind: "import" })).not.toBeNull();
  });
});

describe("appendRows (scrolling table)", () => {
  const row = (id: string): DataRow => ({ id, position: 0, data: {}, updatedAt: "2026-01-01T00:00:00Z" });
  it("adds a later chunk after the rows already shown", () => {
    expect(appendRows([row("a"), row("b")], [row("c")]).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
  it("skips rows the table already has", () => {
    expect(appendRows([row("a"), row("b")], [row("b"), row("c")]).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
});
