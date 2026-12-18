import { describe, expect, it } from "vitest";
import { runHealthCheck } from "./health";
import { SAMPLE_DATASETS, getSample } from "./samples";
import type { DataRow } from "./types";

describe("samples", () => {
  it("are deterministic, well-formed and within the Free row limit", () => {
    expect(SAMPLE_DATASETS.length).toBeGreaterThanOrEqual(2);
    for (const s of SAMPLE_DATASETS) {
      expect(s.rows.length).toBeGreaterThan(20);
      expect(s.rows.length).toBeLessThanOrEqual(500);
      const keys = s.columns.map((c) => c.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const row of s.rows) expect(Object.keys(row).sort()).toEqual([...keys].sort());
    }
    expect(getSample("customers")?.rows).toEqual(SAMPLE_DATASETS[0].rows);
    expect(getSample("nope")).toBeNull();
  });

  it("give the health check something to find", () => {
    for (const s of SAMPLE_DATASETS) {
      const rows: DataRow[] = s.rows.map((data, i) => ({ id: `r${i}`, position: i, updatedAt: "", data }));
      const report = runHealthCheck({ datasetId: s.id, columns: s.columns, rows });
      expect(report.issues.length).toBeGreaterThan(2);
      expect(report.score).toBeLessThan(100);
      expect(report.score).toBeGreaterThan(30);
    }
  });

  it("customers sample has duplicates, missing emails and an invalid email", () => {
    const s = getSample("customers")!;
    const rows: DataRow[] = s.rows.map((data, i) => ({ id: `r${i}`, position: i, updatedAt: "", data }));
    const kinds = runHealthCheck({ datasetId: "c", columns: s.columns, rows }).issues.map((i) => i.id);
    expect(kinds).toContain("duplicate:exact");
    expect(kinds).toContain("missing:email");
    expect(kinds).toContain("format:email");
    expect(kinds.some((k) => k.startsWith("format:status:case"))).toBe(true);
  });
});
