import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { ImportError } from "@/lib/data/errors";
import { analyzeSpreadsheet, cutCsvLines } from "./analyze";
import { PUBLIC_MAX_ROWS } from "./limits";

const enc = (text: string) => new TextEncoder().encode(text);

const CSV = [
  "Name,Email,Status,Amount",
  "Ada,ada@example.com,Paid,100",
  "Bob,bob@example.com,Paid,120",
  "Cy,cy@example.com,Unpaid,90",
  "Di,di@example.com,Unpaid,95",
  "Ed,ed@example.com,paid,110",
  "Flo,flo@example.com,Paid,105",
  "Flo,flo@example.com,Paid,105",
  "Gus ,gus-at-example.com,Paid,",
].join("\n");

describe("analyzeSpreadsheet", () => {
  it("analyses a CSV in memory and returns a summary", async () => {
    const result = await analyzeSpreadsheet("customers.csv", enc(CSV));
    expect(result.rowsChecked).toBe(8);
    expect(result.rowsInFile).toBe(8);
    expect(result.truncated).toBe(false);
    expect(result.score).toBeLessThan(100);
    expect(result.categories.map((c) => c.kind)).toContain("duplicate");
    // Anonymised: the bad email is never echoed whole.
    expect(JSON.stringify(result)).not.toContain("gus-at-example.com");
  });

  it("reads the first sheet of an .xlsx", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Data");
    for (const line of CSV.split("\n")) sheet.addRow(line.split(","));
    const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
    const result = await analyzeSpreadsheet("customers.xlsx", bytes);
    expect(result.rowsChecked).toBe(8);
  });

  it("analyses only the first rows of a long file and says so", async () => {
    const lines = ["Name,Status"];
    for (let i = 0; i < PUBLIC_MAX_ROWS + 300; i += 1) lines.push(`Person ${i},Paid`);
    const result = await analyzeSpreadsheet("big.csv", enc(lines.join("\n")));
    expect(result.rowsChecked).toBe(PUBLIC_MAX_ROWS);
    expect(result.truncated).toBe(true);
  });

  it("flags truncation and an unknown total when the CSV is cut before parsing", async () => {
    const lines = ["Name,Status"];
    for (let i = 0; i < PUBLIC_MAX_ROWS + 5_000; i += 1) lines.push(`P${i},Paid`);
    const result = await analyzeSpreadsheet("huge.csv", enc(lines.join("\n")));
    expect(result.truncated).toBe(true);
    expect(result.rowsInFile).toBeNull();
    expect(result.rowsChecked).toBe(PUBLIC_MAX_ROWS);
  });

  it("rejects unsupported and empty files with friendly import errors", async () => {
    await expect(analyzeSpreadsheet("notes.txt", enc("hello"))).rejects.toBeInstanceOf(ImportError);
    await expect(analyzeSpreadsheet("empty.csv", enc(""))).rejects.toBeInstanceOf(ImportError);
    await expect(analyzeSpreadsheet("old.xls", enc("x"))).rejects.toBeInstanceOf(ImportError);
  });
});

describe("cutCsvLines", () => {
  it("cuts after the Nth newline and leaves short files alone", () => {
    const bytes = enc("a\nb\nc\nd\n");
    expect(new TextDecoder().decode(cutCsvLines(bytes, 2)!)).toBe("a\nb\n");
    expect(cutCsvLines(bytes, 4)).toBeNull();
    expect(cutCsvLines(bytes, 10)).toBeNull();
  });

  it("skips UTF-16 files", () => {
    expect(cutCsvLines(new Uint8Array([0xff, 0xfe, 0x0a, 0x00, 0x0a, 0x00, 0x0a, 0x00]), 1)).toBeNull();
  });
});
