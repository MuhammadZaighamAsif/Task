import { formatCell, isNumericType } from "@/components/data/format";
import type { Column, DataRow } from "./types";

/** A PDF is for reading and printing, not for bulk data: past this the file is cut and says so. Excel and CSV have everything. */
export const PDF_MAX_ROWS = 5000;

/** Header colour of the table (the app's indigo). */
const BRAND: [number, number, number] = [79, 70, 229];

// The built-in PDF fonts only draw Latin text. Common punctuation is mapped to its plain form; anything else becomes "?".
const PUNCTUATION: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2026": "...",
  "\u00A0": " ",
};

export type PdfText = { text: string; replaced: boolean };

/** Text the PDF's built-in font can draw. `replaced` says whether any character had to be swapped for "?". */
export function pdfSafeText(value: string): PdfText {
  let replaced = false;
  let out = "";
  for (const ch of value.replace(/[\r\n\t]+/g, " ")) {
    const mapped = PUNCTUATION[ch];
    if (mapped !== undefined) out += mapped;
    else if (/^[\x20-\x7E\u00A1-\u00FF]$/.test(ch)) out += ch;
    else if (ch === "\u20AC") out += "EUR ";
    else {
      out += "?";
      replaced = true;
    }
  }
  return { text: out, replaced };
}

export type PdfTable = {
  head: string[];
  body: string[][];
  /** Column indexes to right-align (numbers and money). */
  numeric: number[];
  /** Rows left out because of PDF_MAX_ROWS. */
  omitted: number;
  /** Some characters could not be drawn and were replaced. */
  replaced: boolean;
};

/** The cells of the PDF as display text, in the order of the columns. */
export function buildPdfTable(columns: readonly Column[], rows: readonly DataRow[]): PdfTable {
  let replaced = false;
  const safe = (value: string) => {
    const result = pdfSafeText(value);
    replaced ||= result.replaced;
    return result.text;
  };
  const kept = rows.slice(0, PDF_MAX_ROWS);
  return {
    head: columns.map((c) => safe(c.label)),
    body: kept.map((row) => columns.map((c) => safe(formatCell(row.data[c.key], c.type, c.currency)))),
    numeric: columns.flatMap((c, i) => (isNumericType(c.type) ? [i] : [])),
    omitted: Math.max(0, rows.length - kept.length),
    replaced,
  };
}

/** The data as a tidy PDF: title, one table that repeats its header on every page, and page numbers. */
export async function buildPdf(title: string, columns: Column[], rows: DataRow[], now: Date = new Date()): Promise<Uint8Array> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const table = buildPdfTable(columns, rows);
  const safeTitle = pdfSafeText(title).text.slice(0, 120) || "Spreadsheet";
  const wide = columns.length > 5;

  const doc = new jsPDF({ orientation: wide ? "landscape" : "portrait", unit: "pt", format: "a4", compress: true });
  const margin = 36;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(20, 20, 30);
  doc.text(safeTitle, margin, 44);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110, 110, 125);
  const count = rows.length === 1 ? "1 row" : `${rows.length.toLocaleString("en-US")} rows`;
  doc.text(`${count} · ${columns.length} columns · ${now.toISOString().slice(0, 10)}`, margin, 60);

  const fontSize = columns.length > 14 ? 6 : columns.length > 10 ? 7 : columns.length > 6 ? 8 : 9;
  autoTable(doc, {
    startY: 74,
    head: [table.head],
    body: table.body,
    margin: { left: margin, right: margin, bottom: 40 },
    theme: "grid",
    styles: { font: "helvetica", fontSize, cellPadding: 4, overflow: "linebreak", lineColor: [226, 226, 234], lineWidth: 0.4, textColor: [30, 30, 40] },
    headStyles: { fillColor: BRAND, textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [247, 247, 251] },
    columnStyles: Object.fromEntries(table.numeric.map((i) => [i, { halign: "right" as const }])),
    horizontalPageBreak: columns.length > 14,
    showHead: "everyPage",
  });

  const pages = doc.getNumberOfPages();
  const notes = [
    table.omitted > 0 ? `Showing the first ${PDF_MAX_ROWS.toLocaleString("en-US")} of ${rows.length.toLocaleString("en-US")} rows. Export to Excel or CSV for all of them.` : "",
    table.replaced ? "Some characters this PDF font cannot draw are shown as ?. Excel and CSV keep the original text." : "",
  ].filter(Boolean);
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    const height = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 145);
    if (page === pages && notes.length > 0) doc.text(notes, margin, height - 28);
    doc.text(`Page ${page} of ${pages}`, pageWidth - margin, height - 16, { align: "right" });
  }

  return new Uint8Array(doc.output("arraybuffer"));
}
