import { describe, expect, it, vi } from "vitest";
import { ImportError, RowLimitError } from "./errors";
import { failureForAll, saveParsedSheets, sheetDatasetName } from "./import-sheets";
import type { SheetResult } from "./parse";

type Workbook = { id: string; tabName: string; position: number };
const created: { name: string; rows: number; workbook?: Workbook }[] = [];
vi.mock("./store", () => ({
  countDatasets: vi.fn(),
  createDatasetFromRows: vi.fn(async (_db: unknown, args: { name: string; rows: unknown[]; workbook?: Workbook }) => {
    created.push({ name: args.name, rows: args.rows.length, workbook: args.workbook });
    return `id-${created.length}`;
  }),
}));
vi.mock("@/lib/entitlements", () => ({ consumeUsage: vi.fn() }));

const ok = (name: string): SheetResult => ({ name, sheet: { headers: ["Name", "Qty"], rows: [["a", 1], ["b", 2]] } });

describe("dataset names", () => {
  it("uses the file name alone for one sheet and 'file - sheet' for several", () => {
    expect(sheetDatasetName("Q3_sales.xlsx", "Orders", false)).toBe("Q3 sales");
    expect(sheetDatasetName("Q3_sales.xlsx", "Orders", true)).toBe("Q3 sales - Orders");
    expect(sheetDatasetName("Q3_sales.xlsx", "  ", true)).toBe("Q3 sales");
  });

  it("keeps the sheet name when the file name is very long", () => {
    const name = sheetDatasetName(`${"x".repeat(200)}.xlsx`, "Inventory", true);
    expect(name.length).toBeLessThanOrEqual(120);
    expect(name.endsWith(" - Inventory")).toBe(true);
  });
});

describe("saveParsedSheets", () => {
  it("creates one dataset per good sheet and skips the rest with a note", async () => {
    created.length = 0;
    const out = await saveParsedSheets({} as never, {
      ownerId: "u1",
      filename: "book.xlsx",
      multiple: true,
      results: [ok("Orders"), { name: "Notes", error: new ImportError("empty_file", '"Notes" has no data, so we skipped it.') }, ok("Stock")],
    });
    expect(out.datasets.map((d) => d.name)).toEqual(["book - Orders", "book - Stock"]);
    expect(out.skipped).toEqual([{ sheet: "Notes", message: '"Notes" has no data, so we skipped it.' }]);
  });

  it("links the tabs of a multi-sheet import into one workbook, in tab order", async () => {
    created.length = 0;
    await saveParsedSheets({} as never, {
      ownerId: "u1",
      filename: "book.xlsx",
      multiple: true,
      results: [ok("Customers"), { name: "Notes", error: new ImportError("empty_file", "no data") }, ok("Orders")],
    });
    expect(created).toHaveLength(2);
    expect(created[0].workbook).toMatchObject({ tabName: "Customers", position: 0 });
    expect(created[1].workbook).toMatchObject({ tabName: "Orders", position: 1 });
    expect(created[0].workbook?.id).toBeTruthy();
    expect(created[0].workbook?.id).toBe(created[1].workbook?.id);
  });

  it("does not make a workbook of a single sheet", async () => {
    created.length = 0;
    await saveParsedSheets({} as never, { ownerId: "u1", filename: "book.xlsx", multiple: true, results: [ok("Orders")] });
    await saveParsedSheets({} as never, { ownerId: "u1", filename: "list.csv", multiple: false, results: [ok("list")] });
    expect(created.every((c) => c.workbook === undefined)).toBe(true);
  });

  it("throws the sheet's own error when the only sheet fails", async () => {
    const error = new RowLimitError(900, 500);
    await expect(saveParsedSheets({} as never, { ownerId: "u1", filename: "a.csv", multiple: false, results: [{ name: "a", error }] })).rejects.toBe(error);
  });
});

describe("failureForAll", () => {
  it("summarizes several failures", () => {
    const e = failureForAll([
      { sheet: "A", error: new ImportError("empty_file", "A is empty.") },
      { sheet: "B", error: new ImportError("no_header", "B has no header.") },
    ]);
    expect(e).toBeInstanceOf(ImportError);
    expect((e as Error).message).toContain('"A": A is empty.');
    expect((e as Error).message).toContain('"B": B has no header.');
  });

  it("keeps a plan paywall when every sheet is over the row limit", () => {
    const e = failureForAll([
      { sheet: "A", error: new RowLimitError(900, 500) },
      { sheet: "B", error: new RowLimitError(1200, 500) },
    ]);
    expect(e).toBeInstanceOf(RowLimitError);
    expect((e as RowLimitError).used).toBe(1200);
  });

  it("passes an unexpected error through so it is logged, not shown", () => {
    const boom = new Error("db down");
    expect(failureForAll([{ sheet: "A", error: boom }, { sheet: "B", error: new ImportError("empty_file", "x") }])).toBe(boom);
  });
});
