import { describe, expect, it } from "vitest";
import { buildPdf, buildPdfTable, pdfSafeText, PDF_MAX_ROWS } from "./pdf";
import type { Column, DataRow } from "./types";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "amount", label: "Amount", type: "currency", currency: "USD" },
  { key: "due", label: "Due date", type: "date" },
  { key: "paid", label: "Paid", type: "boolean" },
];
const row = (i: number, data: DataRow["data"]): DataRow => ({ id: String(i), position: i, updatedAt: "", data });

describe("pdfSafeText", () => {
  it("keeps Latin text and straightens typographic punctuation", () => {
    expect(pdfSafeText("Café “quoted” – ok…")).toEqual({ text: 'Café "quoted" - ok...', replaced: false });
  });
  it("replaces what the built-in font cannot draw, and says so", () => {
    expect(pdfSafeText("Imran عمران")).toEqual({ text: "Imran ?????", replaced: true });
  });
  it("flattens line breaks and tabs", () => {
    expect(pdfSafeText("a\nb\tc").text).toBe("a b c");
  });
});

describe("buildPdfTable", () => {
  it("formats cells the way the table shows them and right-aligns numbers", () => {
    const table = buildPdfTable(columns, [row(1, { name: "Ali", amount: 1200.5, due: "2026-01-10", paid: true })]);
    expect(table.head).toEqual(["Name", "Amount", "Due date", "Paid"]);
    expect(table.body).toEqual([["Ali", "$1,200.50", "Jan 10, 2026", "Yes"]]);
    expect(table.numeric).toEqual([1]);
    expect(table.omitted).toBe(0);
  });
  it("cuts very long tables and reports how many rows were left out", () => {
    const many = Array.from({ length: PDF_MAX_ROWS + 3 }, (_, i) => row(i, { name: `R${i}`, amount: i, due: null, paid: null }));
    const table = buildPdfTable(columns, many);
    expect(table.body).toHaveLength(PDF_MAX_ROWS);
    expect(table.omitted).toBe(3);
  });
});

describe("buildPdf", () => {
  it("produces a real PDF file", async () => {
    const bytes = await buildPdf("Sales orders", columns, [row(1, { name: "Ali", amount: 5, due: "2026-02-01", paid: false })], new Date("2026-03-04T00:00:00Z"));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
  });
  it("handles an empty sheet", async () => {
    const bytes = await buildPdf("Empty", columns, []);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});
