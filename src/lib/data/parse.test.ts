import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { detectColumns } from "./detect";
import { ImportError, RowLimitError } from "./errors";
import { excelValueToCell, findHeaderRow, inspectSpreadsheet, parseSelectedSheets, parseSpreadsheet, tableToSheet } from "./parse";

const enc = (s: string) => new TextEncoder().encode(s);
const csv = (text: string, maxRows = 500) => parseSpreadsheet({ filename: "data.csv", bytes: enc(text), maxRows });

async function expectCode(promise: Promise<unknown>, code: string) {
  const err = await promise.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(ImportError);
  expect((err as ImportError).code).toBe(code);
}

async function workbookBytes(build: (sheet: ExcelJS.Worksheet) => void): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  build(wb.addWorksheet("Sheet1"));
  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

describe("csv parsing", () => {
  it("reads headers and rows, ignoring a BOM and empty lines", async () => {
    const r = await csv("﻿Name,Email\r\nAli,ali@x.com\r\n\r\nSara,sara@x.com\r\n");
    expect(r.headers).toEqual(["Name", "Email"]);
    expect(r.rows).toEqual([["Ali", "ali@x.com"], ["Sara", "sara@x.com"]]);
  });

  it("auto-detects semicolon and tab delimiters and quoted fields", async () => {
    expect((await csv("a;b\n1;2\n3;4")).headers).toEqual(["a", "b"]);
    expect((await csv("a\tb\n1\t2\n3\t4")).headers).toEqual(["a", "b"]);
    const q = await csv('name,note\n"Ali, Raza","said ""hi"""\n');
    expect(q.rows[0]).toEqual(["Ali, Raza", 'said "hi"']);
  });

  it("drops fully empty columns and rows", async () => {
    const r = await csv("a,,b\n1,,2\n,,\n3,,4");
    expect(r.headers).toEqual(["a", "b"]);
    expect(r.rows).toEqual([["1", "2"], ["3", "4"]]);
  });

  it("names a data column with no header", async () => {
    const r = await csv("a,,c\n1,x,3\n4,y,6");
    const { columns } = detectColumns(r.headers, r.rows);
    expect(columns.map((c) => c.label)).toEqual(["a", "Column 2", "c"]);
  });

  it("skips title rows above the header", async () => {
    const r = await csv("Sales report\nName,Amount,Date\nAli,5,2025-01-01\nSara,6,2025-01-02\n");
    expect(r.headers).toEqual(["Name", "Amount", "Date"]);
    expect(r.rows).toHaveLength(2);
  });

  it("raises friendly typed errors", async () => {
    await expectCode(csv(""), "empty_file");
    await expectCode(csv("\n\n  \n"), "empty_file");
    await expectCode(csv("Name,Email\n"), "empty_file");
    await expectCode(csv("1,2,3\n4,5,6\n"), "no_header");
    await expectCode(parseSpreadsheet({ filename: "data.txt", bytes: enc("a,b"), maxRows: 5 }), "unsupported_type");
    await expectCode(parseSpreadsheet({ filename: "old.xls", bytes: enc("a,b"), maxRows: 5 }), "unsupported_type");
    await expectCode(parseSpreadsheet({ filename: "big.csv", bytes: new Uint8Array(5 * 1024 * 1024 + 1), maxRows: 5 }), "too_large");
    await expectCode(parseSpreadsheet({ filename: "x.csv", bytes: new Uint8Array([0x50, 0x4b, 3, 4]), maxRows: 5 }), "unsupported_type");
    const cols = Array.from({ length: 101 }, (_, i) => `c${i}`).join(",");
    await expectCode(csv(`${cols}\n${cols}\n`), "too_many_columns");
  });

  it("reports the row limit with used and max", async () => {
    const text = `a,b\n${Array.from({ length: 1240 }, (_, i) => `${i},x`).join("\n")}`;
    const err = await csv(text, 500).then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(RowLimitError);
    expect((err as RowLimitError).used).toBe(1240);
    expect((err as RowLimitError).max).toBe(500);
    expect((err as RowLimitError).message).toBe("Your file has 1,240 rows; your plan supports 500.");
  });
});

describe("xlsx parsing", () => {
  it("handles formulas, rich text, hyperlinks, dates and errors", async () => {
    const bytes = await workbookBytes((s) => {
      s.addRow(["Name", "Total", "Site", "Joined", "Bad"]);
      s.addRow([
        { richText: [{ text: "Ali " }, { text: "Raza" }] },
        { formula: "1+2", result: 3 },
        { text: "Example", hyperlink: "https://example.com" },
        new Date(Date.UTC(2025, 0, 5)),
        { formula: "1/0", result: { error: "#DIV/0!" } },
      ]);
      s.addRow(["Sara", 10, "x", new Date(Date.UTC(2025, 0, 6, 14, 30)), null]);
    });
    const r = await parseSpreadsheet({ filename: "x.xlsx", bytes, maxRows: 100 });
    expect(r.headers).toEqual(["Name", "Total", "Site", "Joined", "Bad"]);
    expect(r.rows[0]).toEqual(["Ali Raza", 3, "Example", "2025-01-05", null]);
    expect(r.rows[1][3]).toBe("2025-01-06 14:30");
  });

  it("treats merged header cells as empty and drops empty columns", async () => {
    const bytes = await workbookBytes((s) => {
      s.addRow(["Region", "Q1", null, "Notes"]);
      s.mergeCells("B1:C1");
      s.addRow(["North", 1, 2, null]);
      s.addRow(["South", 3, 4, null]);
    });
    const r = await parseSpreadsheet({ filename: "m.xlsx", bytes, maxRows: 100 });
    expect(r.headers).toEqual(["Region", "Q1", "", "Notes"]);
    expect(r.rows[0].slice(0, 3)).toEqual(["North", 1, 2]);
  });

  it("detects password-protected and corrupt files", async () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3, 4]);
    await expectCode(parseSpreadsheet({ filename: "a.xlsx", bytes: ole, maxRows: 5 }), "password_protected");
    await expectCode(parseSpreadsheet({ filename: "a.xlsx", bytes: enc("hello world"), maxRows: 5 }), "corrupt_file");
    await expectCode(parseSpreadsheet({ filename: "a.xlsx", bytes: new Uint8Array([0x50, 0x4b, 3, 4, 9, 9, 9]), maxRows: 5 }), "corrupt_file");
    await expectCode(parseSpreadsheet({ filename: "a.xlsx", bytes: new Uint8Array(), maxRows: 5 }), "empty_file");
  });

  it("flattens exceljs values", () => {
    expect(excelValueToCell(null)).toBeNull();
    expect(excelValueToCell({ error: "#N/A" })).toBeNull();
    expect(excelValueToCell({ sharedFormula: "A1", result: "ok" })).toBe("ok");
    expect(excelValueToCell({ formula: "x" })).toBeNull();
    expect(excelValueToCell(true)).toBe(true);
  });
});

describe("header detection", () => {
  it("picks the first sufficiently full row", () => {
    expect(findHeaderRow([["Title", null, null], ["a", "b", "c"], ["1", "2", "3"]])).toBe(1);
    expect(findHeaderRow([["a", "b"], ["1", "2"]])).toBe(0);
    expect(findHeaderRow([[null], [null]])).toBe(-1);
  });

  it("skips a full 'Label: value' title block above the real column names", () => {
    const table = [
      ["Name: Ayesha Khan", "Roll No: 23L-3058", "Section: BSE-1B"],
      ["Tasks Performed", "Total Marks", "Obtained Marks"],
      ["Worksheet-1", 10, 9],
    ];
    expect(findHeaderRow(table)).toBe(1);
    expect(tableToSheet(table, 10).headers).toEqual(["Tasks Performed", "Total Marks", "Obtained Marks"]);
  });

  it("keeps a real header row that merely contains a colon, and a lone title cell", () => {
    expect(findHeaderRow([["Item", "Price: USD"], ["Pen", 2]])).toBe(0);
    expect(findHeaderRow([["Name: Ayesha", null, null], ["a", "b", "c"], ["1", "2", "3"]])).toBe(1);
  });

  it("rejects numeric-only headers", () => {
    expect(() => tableToSheet([[1, 2], [3, 4]], 10)).toThrow(ImportError);
  });
});

describe("multi-sheet workbooks", () => {
  async function multiSheetBytes(): Promise<Uint8Array> {
    const wb = new ExcelJS.Workbook();
    const customers = wb.addWorksheet("Customers");
    customers.addRow(["Name", "Email", "City"]);
    for (let i = 0; i < 5; i += 1) customers.addRow([`Person ${i}`, `p${i}@x.com`, "Lahore"]);
    wb.addWorksheet("Empty notes");
    const orders = wb.addWorksheet("Orders");
    orders.addRow(["Order", "Total"]);
    orders.addRow(["A1", 10]);
    orders.addRow(["A2", 20]);
    const numbers = wb.addWorksheet("Only numbers");
    numbers.addRow([1, 2]);
    numbers.addRow([3, 4]);
    return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
  }

  it("lists each sheet with rows, columns and a three-row preview", async () => {
    const sheets = await inspectSpreadsheet({ filename: "book.xlsx", bytes: await multiSheetBytes() });
    expect(sheets.map((s) => [s.name, s.status])).toEqual([
      ["Customers", "ready"],
      ["Empty notes", "empty"],
      ["Orders", "ready"],
      ["Only numbers", "unusable"],
    ]);
    expect(sheets[0]).toMatchObject({ rowCount: 5, columnCount: 3, headers: ["Name", "Email", "City"] });
    expect(sheets[0].preview).toHaveLength(3);
    expect(sheets[0].preview[0]).toEqual(["Person 0", "p0@x.com", "Lahore"]);
    expect(sheets[2]).toMatchObject({ rowCount: 2, columnCount: 2, preview: [["A1", "10"], ["A2", "20"]] });
    expect(sheets[1].note).toBeTruthy();
    expect(sheets[3].note).toBeTruthy();
  });

  async function hiddenTabBytes(): Promise<Uint8Array> {
    const wb = new ExcelJS.Workbook();
    const scratch = wb.addWorksheet("Scratch", { state: "hidden" });
    scratch.addRow(["Tmp", "Calc"]);
    scratch.addRow(["x", 1]);
    const real = wb.addWorksheet("Customers");
    real.addRow(["Name", "City"]);
    real.addRow(["Ayesha", "Lahore"]);
    return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
  }

  it("marks tabs that are hidden in the workbook", async () => {
    const sheets = await inspectSpreadsheet({ filename: "book.xlsx", bytes: await hiddenTabBytes() });
    expect(sheets.map((s) => [s.name, s.hidden === true])).toEqual([
      ["Scratch", true],
      ["Customers", false],
    ]);
  });

  it("imports the visible tab, not a hidden one that comes first", async () => {
    const results = await parseSelectedSheets({ filename: "book.xlsx", bytes: await hiddenTabBytes(), maxRows: 100 });
    expect("sheet" in results[0] && results[0].sheet.headers).toEqual(["Name", "City"]);
  });

  it("inspects a csv as one sheet and applies the same upload checks", async () => {
    const sheets = await inspectSpreadsheet({ filename: "list.csv", bytes: enc("a,b\n1,2\n3,4\n") });
    expect(sheets).toHaveLength(1);
    expect(sheets[0]).toMatchObject({ name: "list", status: "ready", rowCount: 2, columnCount: 2 });
    await expectCode(inspectSpreadsheet({ filename: "x.txt", bytes: enc("a") }), "unsupported_type");
    await expectCode(inspectSpreadsheet({ filename: "x.xlsx", bytes: enc("hello world") }), "corrupt_file");
  });

  it("imports the first sheet with data when none is chosen, as before", async () => {
    const results = await parseSelectedSheets({ filename: "book.xlsx", bytes: await multiSheetBytes(), maxRows: 100 });
    expect(results).toHaveLength(1);
    expect("sheet" in results[0] && results[0].sheet.headers).toEqual(["Name", "Email", "City"]);
  });

  it("parses the chosen sheets and reports the ones that fail on their own", async () => {
    const bytes = await multiSheetBytes();
    const results = await parseSelectedSheets({
      filename: "book.xlsx",
      bytes,
      maxRows: 3,
      sheets: ["Orders", "Customers", "Empty notes", "Missing", "Orders"],
    });
    expect(results.map((r) => r.name)).toEqual(["Orders", "Customers", "Empty notes", "Missing"]);
    expect("sheet" in results[0] && results[0].sheet.rows).toHaveLength(2);
    expect("error" in results[1] && results[1].error).toBeInstanceOf(RowLimitError); // 5 rows, plan allows 3
    expect("error" in results[2] && (results[2].error as ImportError).code).toBe("empty_file");
    expect("error" in results[3] && (results[3].error as ImportError).code).toBe("sheet_not_found");
  });
});
