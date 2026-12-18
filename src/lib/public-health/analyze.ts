import "server-only";

import { detectColumns } from "@/lib/data/detect";
import { ImportError, RowLimitError } from "@/lib/data/errors";
import { runHealthCheck } from "@/lib/data/health";
import { fileExtension, parseSpreadsheet } from "@/lib/data/parse";
import type { DataRow } from "@/lib/data/types";
import { PUBLIC_MAX_ROWS, PUBLIC_MAX_UNZIPPED_BYTES, PUBLIC_PARSE_TIMEOUT_MS } from "./limits";
import { summarizeReport, type PublicHealthResult } from "./summary";
import { declaredUnzippedBytes } from "./zip-guard";

/** What the parser may hold in memory; rows beyond PUBLIC_MAX_ROWS are dropped right after parsing. */
const PARSE_ROW_CEILING = 60_000;
/** CSV is cut after this many lines before parsing, so a 2 MB file of tiny rows costs little. */
const CSV_LINE_CUTOFF = PUBLIC_MAX_ROWS + 500;
const NEWLINE = 0x0a;

/** Bytes up to and including the `maxLines`-th newline, or null when the file is shorter (or not UTF-8/ASCII). */
export function cutCsvLines(bytes: Uint8Array, maxLines: number): Uint8Array | null {
  // UTF-16 files have 2-byte newlines; leave them alone (the 2 MB cap already bounds them).
  if (bytes.length >= 2 && ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff))) return null;
  let lines = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === NEWLINE && ++lines === maxLines) return i + 1 < bytes.length ? bytes.subarray(0, i + 1) : null;
  }
  return null;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new ImportError("corrupt_file", "That file took too long to read. Try a smaller file, or export just the sheet you need.")),
      ms,
    );
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Parse an uploaded sheet in memory and run the deterministic health check on
 * its first PUBLIC_MAX_ROWS rows. Nothing is stored, logged or sent anywhere.
 */
export async function analyzeSpreadsheet(filename: string, bytes: Uint8Array): Promise<PublicHealthResult> {
  const ext = fileExtension(filename);
  let input = bytes;
  let cut = false;

  if (ext === "xlsx") {
    const unzipped = declaredUnzippedBytes(bytes);
    if (unzipped !== null && unzipped > PUBLIC_MAX_UNZIPPED_BYTES) {
      throw new ImportError("too_large", "That workbook expands to far more data than we can check here. Export the sheet you need as CSV, or create a free account.");
    }
  } else if (ext === "csv") {
    const shortened = cutCsvLines(bytes, CSV_LINE_CUTOFF);
    if (shortened) {
      input = shortened;
      cut = true;
    }
  }

  let sheet;
  try {
    sheet = await withTimeout(parseSpreadsheet({ filename, bytes: input, maxRows: PARSE_ROW_CEILING }), PUBLIC_PARSE_TIMEOUT_MS);
  } catch (e) {
    if (e instanceof RowLimitError) {
      throw new ImportError("too_large", "That sheet has more than 60,000 rows. Export a smaller part of it, or create a free account to work with the whole file.");
    }
    throw e;
  }

  const truncated = cut || sheet.rows.length > PUBLIC_MAX_ROWS;
  const rowsInFile = cut ? null : sheet.rows.length;
  const detected = detectColumns(sheet.headers, sheet.rows.slice(0, PUBLIC_MAX_ROWS));

  const rows: DataRow[] = detected.rows.map((data, i) => ({ id: `r${i}`, position: i, data, updatedAt: "" }));
  const report = runHealthCheck({ datasetId: "public", columns: detected.columns, rows });
  return summarizeReport({ report, columns: detected.columns, rows, rowsInFile, truncated, maxRows: PUBLIC_MAX_ROWS });
}
