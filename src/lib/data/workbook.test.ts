import { describe, expect, it } from "vitest";
import type { DatasetSummary } from "./types";
import { cleanTabName, groupDatasets, sheetDatasetName, tabDatasetName, tabNameTaken, workbookBaseName } from "./workbook";

function dataset(id: string, over: Partial<DatasetSummary> = {}): DatasetSummary {
  return { id, slug: id, name: id, sourceFilename: null, columns: [], rowCount: 10, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", ...over };
}
const inBook = (id: string, book: string, position: number, over: Partial<DatasetSummary> = {}) =>
  dataset(id, { workbook: { id: book, tabName: id, position }, sourceFilename: "Sales_2026.xlsx", name: `Sales 2026 - ${id}`, ...over });

describe("tab names", () => {
  it("tidies a name and refuses an empty one", () => {
    expect(cleanTabName("  Q3   orders \n")).toBe("Q3 orders");
    expect(cleanTabName("   ")).toBeNull();
    expect(cleanTabName("x".repeat(300))?.length).toBe(120);
  });

  it("spots a name another tab already has, ignoring capitals and the tab itself", () => {
    const tabs = [{ id: "a", label: "Customers" }, { id: "b", label: "Orders" }];
    expect(tabNameTaken(tabs, " orders ")).toBe(true);
    expect(tabNameTaken(tabs, "Orders", "b")).toBe(false);
    expect(tabNameTaken(tabs, "Invoices")).toBe(false);
  });

  it("names the spreadsheet behind a tab '<workbook> - <tab>' within the length limit", () => {
    expect(tabDatasetName("Sales 2026", "Orders")).toBe("Sales 2026 - Orders");
    expect(tabDatasetName("Sales 2026", "  ")).toBe("Sales 2026");
    expect(tabDatasetName("B".repeat(200), "Orders").length).toBeLessThanOrEqual(120);
    expect(tabDatasetName("B".repeat(200), "Orders").endsWith(" - Orders")).toBe(true);
    // The import keeps working as before.
    expect(sheetDatasetName("Sales_2026.xlsx", "Orders", true)).toBe("Sales 2026 - Orders");
    expect(sheetDatasetName("Sales_2026.xlsx", "Orders", false)).toBe("Sales 2026");
  });

  it("finds the workbook's name: its file, or the sheet it began as without the tab part", () => {
    expect(workbookBaseName("Sales_2026.xlsx", "Sales 2026 - Orders", "Orders")).toBe("Sales 2026");
    expect(workbookBaseName(null, "Pet shop - Orders", "Orders")).toBe("Pet shop");
    expect(workbookBaseName(null, "Pet shop", "Pet shop")).toBe("Pet shop");
    expect(workbookBaseName(null, "Pet shop", null)).toBe("Pet shop");
  });
});

describe("groupDatasets", () => {
  it("leaves ordinary spreadsheets as they are", () => {
    const list = [dataset("a"), dataset("b")];
    expect(groupDatasets(list)).toEqual([{ kind: "sheet", dataset: list[0] }, { kind: "sheet", dataset: list[1] }]);
  });

  it("puts the tabs of a workbook under one entry, in tab order, where its first-listed tab was", () => {
    const list = [dataset("solo"), inBook("Orders", "w1", 1), dataset("other"), inBook("Customers", "w1", 0), inBook("Stock", "w1", 2)];
    const entries = groupDatasets(list);
    expect(entries.map((e) => (e.kind === "sheet" ? e.dataset.id : e.id))).toEqual(["solo", "w1", "other"]);
    const book = entries[1];
    if (book.kind !== "workbook") throw new Error("expected a workbook");
    expect(book.tabs.map((t) => t.id)).toEqual(["Customers", "Orders", "Stock"]);
    expect(book.title).toBe("Sales 2026");
    expect(book.rowCount).toBe(30);
  });

  it("shows the most recent change among the tabs", () => {
    const entries = groupDatasets([inBook("A", "w1", 0, { updatedAt: "2026-12-01T00:00:00Z" }), inBook("B", "w1", 1, { updatedAt: "2026-12-09T00:00:00Z" })]);
    expect(entries[0]).toMatchObject({ kind: "workbook", updatedAt: "2026-12-09T00:00:00Z" });
  });

  it("treats a workbook with one tab left as an ordinary spreadsheet", () => {
    const only = inBook("A", "w1", 0);
    expect(groupDatasets([only])).toEqual([{ kind: "sheet", dataset: only }]);
  });

  it("names a workbook made in the app after the sheet it started from", () => {
    const entries = groupDatasets([
      dataset("pets", { name: "Pet shop", workbook: { id: "w9", tabName: "Pet shop", position: 0 } }),
      dataset("orders", { name: "Pet shop - Orders", workbook: { id: "w9", tabName: "Orders", position: 1 } }),
    ]);
    expect(entries[0]).toMatchObject({ kind: "workbook", title: "Pet shop" });
  });
});
