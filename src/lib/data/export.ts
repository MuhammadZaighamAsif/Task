import "server-only";

import ExcelJS from "exceljs";
import Papa from "papaparse";
import type { CellValue, Column, DataRow } from "./types";

export type ExportFormat = "xlsx" | "csv" | "pdf";

export const EXPORT_CONTENT_TYPES: Record<ExportFormat, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
  pdf: "application/pdf",
};

/** `customers-and-invoices-2026-12-18.xlsx` (ASCII-safe slug + date). */
export function exportFilename(name: string, format: ExportFormat, now: Date = new Date()): string {
  const slug =
    name
      .normalize("NFKD")
      .replace(/[^\x00-\x7f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/g, "") || "dataset";
  return `${slug}-${now.toISOString().slice(0, 10)}.${format}`;
}

function isoToUtcDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

function displayLength(v: CellValue | undefined): number {
  if (v === null || v === undefined) return 0;
  return String(v).length;
}

/** A real .xlsx: bold header, frozen first row, widths, and typed cells. */
export async function buildXlsx(sheetName: string, columns: Column[], rows: DataRow[]): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();
  const safeName = sheetName.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Data";
  const sheet = workbook.addWorksheet(safeName, { views: [{ state: "frozen", ySplit: 1 }] });

  sheet.columns = columns.map((col) => {
    const widest = Math.max(col.label.length, ...rows.slice(0, 500).map((r) => displayLength(r.data[col.key])));
    const numFmt =
      col.type === "currency" ? "#,##0.00" : col.type === "number" ? "#,##0.######" : col.type === "date" ? "yyyy-mm-dd" : undefined;
    return {
      header: col.label,
      key: col.key,
      width: Math.min(50, Math.max(10, widest + 2)),
      style: numFmt ? { numFmt } : {},
    };
  });

  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { vertical: "middle" };
  header.commit();

  for (const row of rows) {
    const values: Record<string, ExcelJS.CellValue> = {};
    for (const col of columns) {
      const v = row.data[col.key];
      if (v === null || v === undefined) {
        values[col.key] = null;
      } else if (col.type === "date" && typeof v === "string") {
        values[col.key] = isoToUtcDate(v) ?? v;
      } else {
        // Strings are written as text cells, so "=1+1" stays text in the sheet.
        values[col.key] = v;
      }
    }
    sheet.addRow(values);
  }

  if (columns.length > 0) {
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  }
  const out = await workbook.xlsx.writeBuffer();
  return new Uint8Array(out as ArrayBuffer);
}

/** Neutralise spreadsheet formulas in text cells (CSV injection), leaving phone numbers and plain text alone. */
export function csvSafeText(value: string): string {
  if (/^[=@\t\r]/.test(value)) return `'${value}`;
  if (/^[+-]/.test(value) && !/^[+-]?[\d\s().-]+$/.test(value)) return `'${value}`;
  return value;
}

/** UTF-8 CSV with a byte-order mark so Excel opens accents and non-Latin text correctly. */
export function buildCsv(columns: Column[], rows: DataRow[]): string {
  const data: (string | number)[][] = [columns.map((c) => csvSafeText(c.label))];
  for (const row of rows) {
    data.push(
      columns.map((c) => {
        const v = row.data[c.key];
        if (v === null || v === undefined) return "";
        if (typeof v === "boolean") return v ? "true" : "false";
        if (typeof v === "number") return v;
        return csvSafeText(v);
      }),
    );
  }
  return `﻿${Papa.unparse(data, { newline: "\r\n" })}`;
}
