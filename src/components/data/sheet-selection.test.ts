import { describe, expect, it } from "vitest";
import type { SheetSummary } from "@/lib/data/parse";
import { defaultCandidates, defaultSelection, importableSheets, isPickOne, needsPicker, sheetBlock, toggleSheet, visibleSheets } from "./sheet-selection";

const sheet = (name: string, status: SheetSummary["status"], rowCount: number): SheetSummary => ({
  name,
  status,
  rowCount,
  columnCount: 2,
  headers: [],
  preview: [],
});

const sheets = [sheet("A", "ready", 10), sheet("Empty", "empty", 0), sheet("Big", "ready", 900), sheet("Bad", "unusable", 0), sheet("B", "ready", 5)];

describe("sheet selection", () => {
  it("hides empty sheets and asks only when several have data", () => {
    expect(visibleSheets(sheets).map((s) => s.name)).toEqual(["A", "Big", "Bad", "B"]);
    expect(needsPicker(sheets)).toBe(true);
    expect(needsPicker([sheet("A", "ready", 3), sheet("Empty", "empty", 0)])).toBe(false);
    expect(needsPicker([sheet("A", "ready", 3)])).toBe(false);
  });

  it("blocks unreadable and over-limit sheets", () => {
    expect(sheetBlock(sheets[0], 500)).toBeNull();
    expect(sheetBlock(sheets[2], 500)).toBe("rows");
    expect(sheetBlock(sheets[3], 500)).toBe("unusable");
    expect(importableSheets(sheets, 500)).toEqual(["A", "B"]);
  });

  it("preselects what the plan has room for", () => {
    expect(defaultSelection(sheets, 500, 100)).toEqual(["A", "B"]);
    expect(defaultSelection(sheets, 500, 1)).toEqual(["A"]);
    expect(defaultSelection(sheets, 500, 0)).toEqual([]);
  });

  it("leaves sheets hidden in the workbook unticked, and does not ask because of them", () => {
    const withHidden = [sheet("A", "ready", 10), { ...sheet("Scratch", "ready", 4), hidden: true }];
    expect(needsPicker(withHidden)).toBe(false);
    expect(needsPicker([...withHidden, sheet("B", "ready", 2)])).toBe(true);
    expect(defaultCandidates([...withHidden, sheet("B", "ready", 2)], 500)).toEqual(["A", "B"]);
    expect(defaultSelection([...withHidden, sheet("B", "ready", 2)], 500, 100)).toEqual(["A", "B"]);
    // Still importable when the person ticks it.
    expect(importableSheets(withHidden, 500)).toEqual(["A", "Scratch"]);
  });

  it("toggles but never past the room", () => {
    expect(toggleSheet(["A"], "B", 2)).toEqual(["A", "B"]);
    expect(toggleSheet(["A"], "C", 2)).toEqual(["A", "C"]);
    expect(toggleSheet(["A", "B"], "C", 2)).toEqual(["A", "B"]);
    expect(toggleSheet(["A", "B"], "A", 3)).toEqual(["B"]);
  });

  it("with room for one spreadsheet, choosing another tab swaps it in", () => {
    expect(isPickOne(1)).toBe(true);
    expect(isPickOne(2)).toBe(false);
    expect(toggleSheet(["A"], "B", 1)).toEqual(["B"]);
    expect(toggleSheet([], "B", 1)).toEqual(["B"]);
    expect(toggleSheet(["B"], "B", 1)).toEqual([]);
  });
});
