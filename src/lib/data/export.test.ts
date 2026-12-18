import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { detectColumns } from "./detect";
import { buildCsv, buildXlsx, csvSafeText, exportFilename } from "./export";
import { parseSpreadsheet } from "./parse";
import type { Column, DataRow } from "./types";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "amount", label: "Amount", type: "currency" },
  { key: "due", label: "Due date", type: "date" },
  { key: "paid", label: "Paid", type: "boolean" },
  { key: "phone", label: "Phone", type: "phone" },
];
const rows: DataRow[] = [
  { id: "1", position: 0, updatedAt: "", data: { name: "Ali, \"the\" Raza", amount: 1200.5, due: "2026-01-10", paid: true, phone: "+92 300 1234567" } },
  { id: "2", position: 1, updatedAt: "", data: { name: "=SUM(A1)", amount: null, due: null, paid: false, phone: null } },
  { id: "3", position: 2, updatedAt: "", data: { name: "Café", amount: 5, due: "2026-02-01", paid: null, phone: null } },
];

describe("exportFilename", () => {
  it("uses a slug and the date", () => {
    expect(exportFilename("Customers & invoices", "xlsx", new Date("2026-12-18T10:00:00Z"))).toBe("customers-and-invoices-2026-12-18.xlsx");
    expect(exportFilename("日本語", "csv", new Date("2026-12-18T10:00:00Z"))).toBe("dataset-2026-12-18.csv");
  });
});

describe("csv", () => {
  it("starts with a BOM, uses original labels and quotes properly", () => {
    const csv = buildCsv(columns, rows);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("Name,Amount,Due date,Paid,Phone");
    expect(lines[1]).toBe('"Ali, ""the"" Raza",1200.5,2026-01-10,true,+92 300 1234567');
    expect(lines[2]).toContain("'=SUM(A1)"); // formula neutralised
    expect(lines[3]).toContain("Café");
  });

  it("neutralises formulas but not phone numbers or plain text", () => {
    expect(csvSafeText("=1+1")).toBe("'=1+1");
    expect(csvSafeText("@cmd")).toBe("'@cmd");
    expect(csvSafeText("+cmd|' /C calc")).toBe("'+cmd|' /C calc");
    expect(csvSafeText("+92 300 1234567")).toBe("+92 300 1234567");
    expect(csvSafeText("hello")).toBe("hello");
  });
});

describe("xlsx", () => {
  it("writes typed cells with a bold header and round-trips through the parser", async () => {
    const bytes = await buildXlsx("Customers", columns, rows);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof wb.xlsx.load>[0]);
    const sheet = wb.worksheets[0];
    expect(sheet.getRow(1).font?.bold).toBe(true);
    expect(sheet.getCell("B2").value).toBe(1200.5);
    expect(sheet.getCell("C2").value).toBeInstanceOf(Date);
    expect(sheet.getCell("D2").value).toBe(true);
    expect(sheet.getCell("A3").value).toBe("=SUM(A1)"); // stays text, not a formula

    const parsed = await parseSpreadsheet({ filename: "x.xlsx", bytes, maxRows: 100 });
    expect(parsed.headers).toEqual(["Name", "Amount", "Due date", "Paid", "Phone"]);
    const { columns: detected, rows: back } = detectColumns(parsed.headers, parsed.rows);
    expect(detected.find((c) => c.key === "due_date")?.type).toBe("date");
    expect(back[0].due_date).toBe("2026-01-10");
    expect(back[0].amount).toBe(1200.5);
    expect(back).toHaveLength(3);
  });
});
