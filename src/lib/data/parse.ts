import "server-only";

import ExcelJS from "exceljs";
import Papa from "papaparse";
import { ImportError, RowLimitError } from "./errors";
import { isEmptyCell, type RawCell } from "./detect";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_COLUMNS = 100;
/** Sheets larger than this are refused before reading cells (memory guard). */
const MAX_SHEET_ROWS = 60_000;
const MAX_COLUMN_INDEX = 2_000;

export type ParsedSheet = { headers: string[]; rows: RawCell[][] };

export type ParseArgs = {
  filename: string;
  bytes: Uint8Array;
  /** Rows the plan allows; a bigger file throws RowLimitError. */
  maxRows: number;
};

const ZIP_MAGIC = [0x50, 0x4b];
const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0];

function startsWith(bytes: Uint8Array, magic: number[]): boolean {
  return magic.every((b, i) => bytes[i] === b);
}

export function fileExtension(filename: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(filename.trim());
  return m ? m[1].toLowerCase() : "";
}

type FileKind = "xlsx" | "csv";

/** Checks shared by every entry point: size, type and the magic bytes of the file. */
function checkUpload(filename: string, bytes: Uint8Array): FileKind {
  if (bytes.byteLength === 0) {
    throw new ImportError("empty_file", "That file is empty. Add your column names and some rows, then try again.");
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new ImportError("too_large", "That file is larger than 5 MB. Remove unused sheets or rows and try again.");
  }
  const ext = fileExtension(filename);
  if (ext === "xls") {
    throw new ImportError("unsupported_type", "Old .xls files aren't supported. In Excel, choose Save As, then Excel Workbook (.xlsx), and upload that.");
  }
  if (ext !== "xlsx" && ext !== "csv") {
    throw new ImportError("unsupported_type", "We can read .xlsx and .csv files. Please upload one of those.");
  }
  if (ext === "xlsx") {
    if (startsWith(bytes, OLE_MAGIC)) {
      throw new ImportError("password_protected", "This file looks password-protected. Remove the password in Excel (File, Info, Protect Workbook) and upload it again.");
    }
    if (!startsWith(bytes, ZIP_MAGIC)) {
      throw new ImportError("corrupt_file", "We couldn't open that file. It may be damaged or not a real .xlsx. Try re-saving it from Excel.");
    }
  } else if (startsWith(bytes, ZIP_MAGIC) || startsWith(bytes, OLE_MAGIC)) {
    throw new ImportError("unsupported_type", "That file is an Excel workbook with a .csv name. Rename it to .xlsx and upload it again.");
  }
  return ext;
}

/** Parse the first sheet of an .xlsx, or a .csv, into header strings and raw rows. */
export async function parseSpreadsheet({ filename, bytes, maxRows }: ParseArgs): Promise<ParsedSheet> {
  const kind = checkUpload(filename, bytes);
  if (kind === "csv") return tableToSheet(readCsv(bytes), maxRows);
  const workbook = await openWorkbook(bytes);
  // A hidden tab is only used when nothing visible has data.
  const sheet =
    workbook.worksheets.find((s) => s.actualRowCount > 0 && s.state === "visible") ??
    workbook.worksheets.find((s) => s.actualRowCount > 0) ??
    workbook.worksheets[0];
  if (!sheet || sheet.actualRowCount === 0) {
    throw new ImportError("empty_file", "That workbook has no data on its first sheet.");
  }
  return tableToSheet(readWorksheet(sheet, maxRows), maxRows);
}

const PREVIEW_ROWS = 3;
const PREVIEW_COLUMNS = 8;
const PREVIEW_CELL_CHARS = 40;

export type SheetSummary = {
  name: string;
  /** "ready" can be imported; "empty" has no data; "unusable" has data we can't read (note says why). */
  status: "ready" | "empty" | "unusable";
  /** Data rows under the header row. */
  rowCount: number;
  columnCount: number;
  /** Header labels and the first rows as display text, clipped to a few columns. */
  headers: string[];
  preview: string[][];
  note?: string;
  /** The sheet is hidden in the workbook (people hide helper and scratch tabs on purpose). */
  hidden?: boolean;
};

function previewText(value: RawCell): string {
  const text = value === null ? "" : String(value).trim();
  return text.length > PREVIEW_CELL_CHARS ? `${text.slice(0, PREVIEW_CELL_CHARS - 1)}…` : text;
}

function summarizeTable(name: string, table: RawCell[][]): SheetSummary {
  try {
    const sheet = tableToSheet(table, Number.POSITIVE_INFINITY);
    return {
      name,
      status: "ready",
      rowCount: sheet.rows.length,
      columnCount: sheet.headers.length,
      headers: sheet.headers.slice(0, PREVIEW_COLUMNS).map(previewText),
      preview: sheet.rows.slice(0, PREVIEW_ROWS).map((r) => r.slice(0, PREVIEW_COLUMNS).map(previewText)),
    };
  } catch (e) {
    if (!(e instanceof ImportError)) throw e;
    const status = e.code === "empty_file" ? "empty" : "unusable";
    return { name, status, rowCount: 0, columnCount: 0, headers: [], preview: [], note: e.message };
  }
}

function summarizeWorksheet(sheet: ExcelJS.Worksheet): SheetSummary {
  if (sheet.actualRowCount === 0) {
    return { name: sheet.name, status: "empty", rowCount: 0, columnCount: 0, headers: [], preview: [], note: "This sheet has no data." };
  }
  try {
    return summarizeTable(sheet.name, readWorksheet(sheet, Number.POSITIVE_INFINITY));
  } catch (e) {
    if (!(e instanceof RowLimitError)) throw e;
    return { name: sheet.name, status: "unusable", rowCount: e.used, columnCount: 0, headers: [], preview: [], note: "This sheet is too large to import." };
  }
}

/**
 * List what is in an upload without keeping anything: every sheet of a workbook
 * (name, rows, columns, first rows), or the single table of a CSV.
 */
export async function inspectSpreadsheet({ filename, bytes }: Omit<ParseArgs, "maxRows">): Promise<SheetSummary[]> {
  const kind = checkUpload(filename, bytes);
  if (kind === "csv") return [summarizeTable(sheetNameFromFile(filename), readCsv(bytes))];
  const workbook = await openWorkbook(bytes);
  return workbook.worksheets.map((sheet): SheetSummary => {
    const summary = summarizeWorksheet(sheet);
    return sheet.state === "visible" ? summary : { ...summary, hidden: true };
  });
}

/** One sheet's outcome: its parsed rows, or why it could not be read. */
export type SheetResult = { name: string; sheet: ParsedSheet } | { name: string; error: unknown };

function sheetNameFromFile(filename: string): string {
  return filename.replace(/\.[a-z0-9]+$/i, "").trim() || "Sheet1";
}

/**
 * Parse the chosen sheets of a workbook (default: the first sheet with data, as
 * parseSpreadsheet does). A CSV is a single sheet. A sheet that fails (empty, too
 * many rows, no header) is reported on its own so the others can still import.
 */
export async function parseSelectedSheets({ filename, bytes, maxRows, sheets }: ParseArgs & { sheets?: string[] }): Promise<SheetResult[]> {
  const kind = checkUpload(filename, bytes);
  if (kind === "csv") {
    const name = sheetNameFromFile(filename);
    try {
      return [{ name, sheet: tableToSheet(readCsv(bytes), maxRows) }];
    } catch (error) {
      return [{ name, error }];
    }
  }
  if (!sheets || sheets.length === 0) {
    return [{ name: "", sheet: await parseSpreadsheet({ filename, bytes, maxRows }) }];
  }

  const workbook = await openWorkbook(bytes);
  return [...new Set(sheets)].map((name): SheetResult => {
    const worksheet = workbook.getWorksheet(name);
    if (!worksheet) return { name, error: new ImportError("sheet_not_found", `We couldn't find a sheet called "${name}" in that workbook.`) };
    if (worksheet.actualRowCount === 0) return { name, error: new ImportError("empty_file", `"${name}" has no data, so we skipped it.`) };
    try {
      return { name, sheet: tableToSheet(readWorksheet(worksheet, maxRows), maxRows) };
    } catch (error) {
      return { name, error };
    }
  });
}

// ---------------------------------------------------------------------------
// xlsx
// ---------------------------------------------------------------------------

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function dateToCell(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null;
  const iso = d.toISOString();
  const day = iso.slice(0, 10);
  const hasTime = d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0 || d.getUTCSeconds() !== 0;
  return hasTime ? `${day} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : day;
}

/** Reduce any exceljs cell value to a plain JSON primitive. */
export function excelValueToCell(value: ExcelJS.CellValue): RawCell {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value;
  if (value instanceof Date) return dateToCell(value);
  if (typeof value === "object") {
    if ("error" in value) return null;
    if ("richText" in value) return value.richText.map((r) => r.text).join("");
    if ("hyperlink" in value) {
      const t = value.text as unknown;
      if (typeof t === "string") return t;
      if (typeof t === "object" && t !== null && "richText" in t) {
        return (t as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join("");
      }
      return value.hyperlink.replace(/^mailto:/i, "");
    }
    if ("formula" in value || "sharedFormula" in value) {
      const result = (value as { result?: ExcelJS.CellFormulaValue["result"] }).result;
      if (result === undefined || result === null) return null;
      if (typeof result === "object" && !(result instanceof Date)) return null; // error result
      return excelValueToCell(result as ExcelJS.CellValue);
    }
  }
  return null;
}

async function openWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new ImportError("corrupt_file", "We couldn't open that file. It may be damaged or password-protected. Try re-saving it from Excel.");
  }
  return workbook;
}

function readWorksheet(sheet: ExcelJS.Worksheet, maxRows: number): RawCell[][] {
  if (sheet.actualRowCount > MAX_SHEET_ROWS) {
    throw new RowLimitError(sheet.actualRowCount, maxRows, `Your file has ${sheet.actualRowCount.toLocaleString("en-US")} rows; your plan supports ${maxRows.toLocaleString("en-US")}.`);
  }

  const table: RawCell[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: RawCell[] = [];
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      if (colNumber > MAX_COLUMN_INDEX) return;
      if (cell.type === ExcelJS.ValueType.Merge) {
        // A merged cell repeats its master's value. Keep it for cells merged
        // down a column (a category spanning rows); ignore sideways repeats.
        if (cell.master.col !== cell.col) return;
      }
      cells[colNumber - 1] = excelValueToCell(cell.value);
    });
    for (let i = 0; i < cells.length; i += 1) if (cells[i] === undefined) cells[i] = null;
    table.push(cells);
  });
  return table;
}

// ---------------------------------------------------------------------------
// csv
// ---------------------------------------------------------------------------

function decodeText(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  return new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
}

function readCsv(bytes: Uint8Array): RawCell[][] {
  const text = decodeText(bytes);
  if (text.includes("\u0000")) {
    throw new ImportError("corrupt_file", "That doesn't look like a text CSV file. Try exporting it again as CSV (UTF-8).");
  }
  const result = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t", "|"],
    dynamicTyping: false,
  });
  return result.data.map((row) => row.map((v) => (typeof v === "string" ? v : null)));
}

// ---------------------------------------------------------------------------
// shared: header row, empty row/column cleanup, limits
// ---------------------------------------------------------------------------

function cellText(v: RawCell): string {
  if (v === null) return "";
  return typeof v === "string" ? v.trim() : String(v);
}

/** The header is the first row with at least half as many filled cells as the fullest of the first rows. */
export function findHeaderRow(table: RawCell[][]): number {
  const counts = table.map((r) => r.filter((c) => !isEmptyCell(c)).length);
  const sample = counts.slice(0, 10);
  const widest = Math.max(0, ...sample);
  const threshold = Math.max(1, Math.ceil(widest / 2));
  const first = counts.findIndex((n) => n >= threshold);
  if (first < 0) return first;
  // A title block above the table ("Name: Ayesha | Roll No: 12 | Section: B") is full of cells,
  // but it describes the document; the real column names are the next qualifying row.
  if (isMetadataRow(table[first])) {
    const next = counts.findIndex((n, i) => i > first && i < 10 && n >= threshold && !isMetadataRow(table[i]));
    if (next > first) return next;
  }
  return first;
}

/** Two or more filled cells that all read "Label: value", like a form's header block. */
function isMetadataRow(row: RawCell[]): boolean {
  const filled = row.filter((c) => !isEmptyCell(c));
  return filled.length >= 2 && filled.every((c) => typeof c === "string" && /^[^:\n]{1,40}:\s*\S/.test(c.trim()));
}

export function tableToSheet(table: RawCell[][], maxRows: number): ParsedSheet {
  const nonEmptyRows = table.filter((r) => r.some((c) => !isEmptyCell(c)));
  if (nonEmptyRows.length === 0) {
    throw new ImportError("empty_file", "That file is empty. Add your column names and some rows, then try again.");
  }

  const headerIndex = findHeaderRow(table);
  if (headerIndex < 0) {
    throw new ImportError("no_header", "We couldn't find column names in the first row.");
  }
  const headerRow = table[headerIndex];
  const filled = headerRow.filter((c) => !isEmptyCell(c));
  const textual = filled.filter((c) => typeof c === "string" && !/^[\d\s.,$£€%-]+$/.test(c));
  if (textual.length === 0 || textual.length < filled.length / 2) {
    throw new ImportError("no_header", "We couldn't find column names in the first row. Put a name above each column and try again.");
  }

  const dataRows = table.slice(headerIndex + 1).filter((r) => r.some((c) => !isEmptyCell(c)));
  if (dataRows.length === 0) {
    throw new ImportError("empty_file", "We found column names but no rows of data underneath them.");
  }
  if (dataRows.length > maxRows) {
    throw new RowLimitError(
      dataRows.length,
      maxRows,
      `Your file has ${dataRows.length.toLocaleString("en-US")} rows; your plan supports ${maxRows.toLocaleString("en-US")}.`,
    );
  }

  // Keep columns that have a header or any data; drop fully empty ones.
  const width = Math.max(headerRow.length, ...dataRows.map((r) => r.length));
  const keep: number[] = [];
  for (let i = 0; i < width; i += 1) {
    const hasHeader = !isEmptyCell(headerRow[i] ?? null);
    const hasData = dataRows.some((r) => !isEmptyCell(r[i] ?? null));
    if (hasHeader || hasData) keep.push(i);
  }
  if (keep.length > MAX_COLUMNS) {
    throw new ImportError("too_many_columns", `Your sheet has ${keep.length} columns; we support up to ${MAX_COLUMNS}. Remove the ones you don't need and try again.`);
  }
  if (keep.length === 0) {
    throw new ImportError("empty_file", "That file is empty. Add your column names and some rows, then try again.");
  }

  const headers = keep.map((i) => cellText(headerRow[i] ?? null));
  const rows = dataRows.map((r) => keep.map((i) => r[i] ?? null));
  return { headers, rows };
}
