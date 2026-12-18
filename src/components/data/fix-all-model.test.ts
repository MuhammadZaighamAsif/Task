import { describe, expect, it } from "vitest";
import { MAX_PLANS } from "@/lib/data/apply-many";
import type { ActionPlan, HealthIssue, HealthReport } from "@/lib/data/types";
import { collectFixes, fixAllLabel, readApplyManyBody, totalRows, type FixItem } from "./fix-all-model";

const del: ActionPlan = { kind: "delete", where: { filters: [], match: "all" } };
const upd: ActionPlan = { kind: "update", where: { filters: [], match: "all" }, set: { city: "Lahore" } };

function issue(id: string, kind: HealthIssue["kind"], fix: ActionPlan | null, rows = 2): HealthIssue {
  return {
    id,
    kind,
    severity: "medium",
    column: null,
    rowIds: Array.from({ length: rows }, (_, i) => `${id}-${i}`),
    message: `Problem ${id}`,
    fix,
    fixLabel: fix ? `Fix ${id}` : null,
  };
}

function report(issues: HealthIssue[]): HealthReport {
  return { datasetId: "d", checkedAt: "2026-12-18T00:00:00Z", rowCount: 100, score: 70, issues };
}

describe("collectFixes", () => {
  it("lists only open issues that have a fix, duplicates first", () => {
    const set = collectFixes(
      report([issue("fmt", "format", upd), issue("dup", "duplicate", del), issue("none", "missing", null), issue("done", "whitespace", upd)]),
      new Set(["done"]),
    );
    expect(set.items.map((i) => i.issueId)).toEqual(["dup", "fmt"]);
    expect(set.items[0]).toMatchObject({ removes: true, rows: 2, label: "Fix dup", plan: del });
    expect(set.items[1].removes).toBe(false);
    expect(set.truncated).toBe(false);
  });

  it("caps at what the server accepts and says so", () => {
    const many = Array.from({ length: MAX_PLANS + 5 }, (_, i) => issue(`i${i}`, "format", upd));
    const set = collectFixes(report(many), new Set());
    expect(set.items).toHaveLength(MAX_PLANS);
    expect(set.available).toBe(MAX_PLANS + 5);
    expect(set.truncated).toBe(true);
    expect(fixAllLabel(set)).toBe(`Fix the first ${MAX_PLANS} issues`);
  });

  it("handles no report", () => {
    expect(collectFixes(null, new Set())).toEqual({ items: [], available: 0, truncated: false });
  });
});

describe("labels and totals", () => {
  it("labels the button with the count", () => {
    const set = collectFixes(report([issue("a", "format", upd), issue("b", "format", upd)]), new Set());
    expect(fixAllLabel(set)).toBe("Fix all 2 issues");
    expect(totalRows(set.items)).toBe(4);
  });
});

describe("readApplyManyBody", () => {
  const items: FixItem[] = ["a", "b", "c"].map((id) => ({ issueId: id, label: id, message: id, rows: 1, removes: false, plan: upd }));

  it("marks every issue handled after a clean run", () => {
    const outcome = readApplyManyBody(items, { changeIds: ["1", "2", "3"], summary: "Applied 3 fixes.", failure: null });
    expect(outcome).toEqual({ issueIds: ["a", "b", "c"], changeIds: ["1", "2", "3"], summary: "Applied 3 fixes.", stopped: false });
  });

  it("marks only the fixes before the failure when the run stopped", () => {
    const outcome = readApplyManyBody(items, { changeIds: ["1"], summary: "Stopped.", failure: { index: 1, message: "x" } });
    expect(outcome).toMatchObject({ issueIds: ["a"], changeIds: ["1"], stopped: true });
  });

  it("returns null for anything that is not a reply from this route", () => {
    expect(readApplyManyBody(items, null)).toBeNull();
    expect(readApplyManyBody(items, { error: "server_error" })).toBeNull();
  });
});
