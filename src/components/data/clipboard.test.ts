import { describe, expect, it } from "vitest";
import { clampRange, inRange, isSingleCell, makeRange, rangeCellCount } from "./cell-range";
import { parseClipboardText, toClipboardText } from "./clipboard";
import { EMPTY_DRAFTS, draftCount, redoDraft, stageDraft, stageDrafts, undoDraft } from "./draft-edits";
import { planPaste, rangeToGrid } from "./paste-plan";
import type { Column, DataRow } from "@/lib/data/types";

describe("parseClipboardText", () => {
  it("reads one cell, a row and a block", () => {
    expect(parseClipboardText("hello")).toEqual([["hello"]]);
    expect(parseClipboardText("a\tb\tc")).toEqual([["a", "b", "c"]]);
    expect(parseClipboardText("a\tb\r\nc\td\r\n")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("keeps empty cells and empty rows in place", () => {
    expect(parseClipboardText("a\t\tc\n\nd")).toEqual([["a", "", "c"], [""], ["d"]]);
  });

  it("reads quoted cells with tabs, new lines and doubled quotes", () => {
    expect(parseClipboardText('"line1\nline2"\t"say ""hi"""\tplain')).toEqual([["line1\nline2", 'say "hi"', "plain"]]);
  });

  it("treats an unclosed quote as plain text", () => {
    expect(parseClipboardText('"oops\tb')).toEqual([['"oops\tb']]);
  });

  it("round-trips through toClipboardText", () => {
    const grid = [
      ["a", "b\tc", 'd"e'],
      ["multi\nline", "", "z"],
    ];
    expect(parseClipboardText(toClipboardText(grid))).toEqual(grid);
  });
});

describe("cell ranges", () => {
  it("normalises a drag in any direction", () => {
    const range = makeRange({ row: 4, col: 3 }, { row: 1, col: 0 });
    expect(range).toEqual({ r1: 1, c1: 0, r2: 4, c2: 3 });
    expect(inRange(range, 2, 2)).toBe(true);
    expect(inRange(range, 5, 2)).toBe(false);
    expect(rangeCellCount(range)).toBe(16);
    expect(isSingleCell(makeRange({ row: 1, col: 1 }, { row: 1, col: 1 }))).toBe(true);
    expect(clampRange({ r1: -2, c1: 0, r2: 99, c2: 99 }, 5, 3)).toEqual({ r1: 0, c1: 0, r2: 5, c2: 3 });
  });
});

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "amount", label: "Amount", type: "currency" },
  { key: "due", label: "Due", type: "date" },
  { key: "paid", label: "Paid", type: "boolean" },
];
const row = (id: string, data: DataRow["data"]): DataRow => ({ id, position: 0, updatedAt: "", data });
const rows = [
  row("r1", { name: "Ali", amount: 100, due: "2026-01-10", paid: true }),
  row("r2", { name: "Sara", amount: 200, due: null, paid: false }),
  row("r3", { name: "Omar", amount: null, due: null, paid: null }),
];
const at = (r: number, c: number) => ({ r1: r, c1: c, r2: r, c2: c });

describe("rangeToGrid", () => {
  it("writes raw values: numbers plain, yes/no as TRUE/FALSE, empty as nothing", () => {
    expect(rangeToGrid({ r1: 0, c1: 0, r2: 2, c2: 3 }, rows, columns)).toEqual([
      ["Ali", "100", "2026-01-10", "TRUE"],
      ["Sara", "200", "", "FALSE"],
      ["Omar", "", "", ""],
    ]);
  });
});

describe("planPaste", () => {
  it("converts a block from Google Sheets to the column types", () => {
    const grid = parseClipboardText("Zed\t$1,250.50\t20/03/2026\tyes\nYan\tRs 300\t21/03/2026\tno");
    const plan = planPaste({ grid, selection: at(0, 0), rows, columns, canAddRows: false });
    expect(plan.skipped).toBe(0);
    expect(plan.edits).toHaveLength(8);
    const byKey = Object.fromEntries(plan.edits.filter((e) => e.rowIndex === 0).map((e) => [e.column.key, e.value]));
    expect(byKey).toEqual({ name: "Zed", amount: 1250.5, due: "2026-03-20", paid: true });
  });

  it("skips values that do not fit instead of guessing", () => {
    const plan = planPaste({ grid: [["x", "not a number", "someday", "maybe"]], selection: at(0, 0), rows, columns, canAddRows: false });
    expect(plan.edits.map((e) => e.column.key)).toEqual(["name"]);
    expect(plan.skipped).toBe(3);
  });

  it("clears a cell when an empty cell is pasted", () => {
    const plan = planPaste({ grid: [[""]], selection: at(0, 1), rows, columns, canAddRows: false });
    expect(plan.edits).toEqual([{ rowIndex: 0, column: columns[1], value: null }]);
  });

  it("fills a whole selection with one copied cell", () => {
    const plan = planPaste({ grid: [["Paid late"]], selection: { r1: 0, c1: 0, r2: 2, c2: 0 }, rows, columns, canAddRows: false });
    expect(plan.edits.map((e) => [e.rowIndex, e.value])).toEqual([
      [0, "Paid late"],
      [1, "Paid late"],
      [2, "Paid late"],
    ]);
  });

  it("adds rows below the table only when allowed, and says when it had to leave some out", () => {
    const grid = [["A", "1"], ["B", "2"], ["C", "3"]];
    const blocked = planPaste({ grid, selection: at(2, 0), rows, columns, canAddRows: false });
    expect(blocked.edits).toHaveLength(2);
    expect(blocked.newRows).toHaveLength(0);
    expect(blocked.clipped).toBe(true);

    const allowed = planPaste({ grid, selection: at(2, 0), rows, columns, canAddRows: true });
    expect(allowed.edits).toHaveLength(2);
    expect(allowed.newRows).toEqual([
      { name: "B", amount: 2, due: null, paid: null },
      { name: "C", amount: 3, due: null, paid: null },
    ]);
    expect(allowed.clipped).toBe(false);
  });

  it("drops columns that run past the last one", () => {
    const plan = planPaste({ grid: [["a", "1", "2026-01-01", "yes", "extra"]], selection: at(0, 0), rows, columns, canAddRows: false });
    expect(plan.edits).toHaveLength(4);
    expect(plan.clipped).toBe(true);
  });
});

describe("one undo step per paste", () => {
  it("undoes and redoes a whole paste together, and a single edit on its own", () => {
    let s = stageDraft(EMPTY_DRAFTS, "r1", "name", "Ali", "Zed");
    s = stageDrafts(s, [
      { rowId: "r1", colKey: "amount", saved: 100, value: 1 },
      { rowId: "r2", colKey: "amount", saved: 200, value: 2 },
      { rowId: "r3", colKey: "amount", saved: null, value: 3 },
    ]);
    expect(draftCount(s)).toBe(4);
    s = undoDraft(s);
    expect(draftCount(s)).toBe(1);
    s = redoDraft(s);
    expect(draftCount(s)).toBe(4);
    s = undoDraft(undoDraft(s));
    expect(draftCount(s)).toBe(0);
    expect(redoDraft(redoDraft(s)).drafts).toEqual({
      r1: { name: "Zed", amount: 1 },
      r2: { amount: 2 },
      r3: { amount: 3 },
    });
  });

  it("forgets what could be redone once a new edit is made", () => {
    let s = stageDraft(EMPTY_DRAFTS, "r1", "name", "Ali", "Zed");
    s = undoDraft(s);
    s = stageDraft(s, "r1", "name", "Ali", "Sara");
    expect(redoDraft(s)).toBe(s);
  });

  it("returns the same state when nothing would change", () => {
    expect(stageDrafts(EMPTY_DRAFTS, [{ rowId: "r1", colKey: "name", saved: "Ali", value: "Ali" }])).toBe(EMPTY_DRAFTS);
  });
});
