import "server-only";

import { randomUUID } from "node:crypto";
import type { NextResponse } from "next/server";
import { consumeUsage } from "@/lib/entitlements";
import { detectColumns } from "./detect";
import { ImportError, RowLimitError } from "./errors";
import { errorResponse, json, limitReached, type Authorized } from "./http";
import { fileExtension, MAX_FILE_BYTES, type SheetResult } from "./parse";
import { countDatasets, createDatasetFromRows, type Db } from "./store";

const NAME_MAX = 120;

/** "Q3_sales.xlsx" -> "Q3 sales". */
export function datasetNameFromFile(filename: string): string {
  const base = filename.replace(/\.[a-z0-9]+$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return (base || "Untitled dataset").slice(0, NAME_MAX);
}

/** One dataset per sheet is named "<file name> - <sheet name>"; a lone sheet keeps the file name. */
export function sheetDatasetName(filename: string, sheetName: string, multiple: boolean): string {
  const fileName = datasetNameFromFile(filename);
  const sheet = sheetName.replace(/\s+/g, " ").trim();
  if (!multiple || !sheet) return fileName;
  // Keep both halves readable when the combined name would be cut at the limit.
  const room = NAME_MAX - 3;
  const sheetPart = sheet.slice(0, Math.max(20, room - fileName.length));
  return `${fileName.slice(0, room - sheetPart.length)} - ${sheetPart}`;
}

export type ImportedDataset = { id: string; name: string; sheet: string; rows: number };
export type SkippedSheet = { sheet: string; message: string };

/** The one error to report when no sheet could be imported. */
export function failureForAll(failures: { sheet: string; error: unknown }[]): unknown {
  if (failures.length === 1) return failures[0].error;
  const quote = (f: { sheet: string }) => `"${f.sheet}"`;
  if (failures.every((f) => f.error instanceof RowLimitError)) {
    const worst = failures.map((f) => f.error as RowLimitError).sort((a, b) => b.used - a.used)[0];
    const max = worst.max;
    return new RowLimitError(worst.used, max, `None of the selected sheets fit your plan, which supports ${max.toLocaleString("en-US")} rows per spreadsheet.`);
  }
  if (failures.some((f) => !(f.error instanceof ImportError || f.error instanceof RowLimitError))) {
    // An unexpected (storage) error: let the route log it and answer generically.
    return failures.find((f) => !(f.error instanceof ImportError || f.error instanceof RowLimitError))?.error;
  }
  const detail = failures
    .slice(0, 3)
    .map((f) => `${quote(f)}: ${(f.error as Error).message}`)
    .join(" ");
  return new ImportError("empty_file", `We couldn't import any of the selected sheets. ${detail}`);
}

/**
 * Turn parsed sheets into datasets, one per sheet. Sheets that fail (empty, too
 * many rows, ...) are skipped with a note while the rest import. Throws when
 * nothing could be created, so the caller can refund the import.
 */
export async function saveParsedSheets(
  supabase: Db,
  args: { ownerId: string; filename: string; results: SheetResult[]; multiple: boolean },
): Promise<{ datasets: ImportedDataset[]; skipped: SkippedSheet[] }> {
  const datasets: ImportedDataset[] = [];
  const skipped: SkippedSheet[] = [];
  const failures: { sheet: string; error: unknown }[] = [];
  // Sheets imported together from one workbook are linked, so the sheet page can show them as tabs.
  const workbookId = args.multiple && args.results.length > 1 ? randomUUID() : null;
  let tab = 0;

  for (const result of args.results) {
    try {
      if ("error" in result) throw result.error;
      const { columns, rows, assumedDayFirst } = detectColumns(result.sheet.headers, result.sheet.rows);
      if (columns.length === 0 || rows.length === 0) {
        throw new ImportError("empty_file", "We couldn't find any data rows in that file.");
      }
      const name = sheetDatasetName(args.filename, result.name, args.multiple);
      const id = await createDatasetFromRows(supabase, {
        ownerId: args.ownerId,
        name,
        sourceFilename: args.filename,
        columns,
        rows,
        summary: `Imported ${rows.length.toLocaleString("en-US")} ${rows.length === 1 ? "row" : "rows"} from ${args.filename}${args.multiple && result.name ? ` (${result.name})` : ""}${
          assumedDayFirst.length > 0
            ? `. ${assumedDayFirst.slice(0, 3).map((l) => `"${l}"`).join(", ")} ${assumedDayFirst.length === 1 ? "was" : "were"} read as day/month/year. Check them if your file puts the month first`
            : ""
        }`,
        actor: "user",
        ...(workbookId ? { workbook: { id: workbookId, tabName: result.name || name, position: tab } } : {}),
      });
      tab += 1;
      datasets.push({ id, name, sheet: result.name, rows: rows.length });
    } catch (error) {
      failures.push({ sheet: result.name, error });
      skipped.push({
        sheet: result.name,
        message: error instanceof ImportError || error instanceof RowLimitError ? error.message : "Something went wrong while importing it.",
      });
    }
  }

  if (datasets.length === 0) throw failureForAll(failures);
  return { datasets, skipped };
}

/**
 * Before reading anything: make sure the plan has room for `sheetCount` new
 * datasets (importing nothing otherwise) and take the one `regeneration` usage
 * unit an import costs, however many sheets it holds. Returns a response to send
 * back when the import must stop, or null when it may go ahead. After a null,
 * the caller must refundUsage("regeneration") if the import then fails.
 */
export async function reserveImport({ viewer, supabase }: Authorized, sheetCount: number, scope: string): Promise<NextResponse | null> {
  try {
    const existing = await countDatasets(supabase);
    const max = viewer.limits.datasets;
    if (existing + sheetCount > max) {
      const room = Math.max(0, max - existing);
      const message =
        room === 0
          ? "You've reached the spreadsheet limit on your plan."
          : `Your plan has room for ${room} more ${room === 1 ? "spreadsheet" : "spreadsheets"}, but you chose ${sheetCount}. Pick fewer sheets, or upgrade for more.`;
      return limitReached("datasets", existing, max, message);
    }
  } catch (e) {
    return errorResponse(e, `${scope}:count`);
  }

  try {
    const usage = await consumeUsage(viewer, "regeneration");
    if (!usage.allowed) return limitReached("regeneration", usage.used, usage.max);
  } catch {
    console.error(`[${scope}] usage check failed`);
    return json({ error: "server_error", message: "We couldn't check your usage. Please try again." }, 500);
  }
  return null;
}

/** The uploaded `file` field if it is an .xlsx/.csv of acceptable size, or the 400 to send back. */
export async function readUploadedFile(request: Request): Promise<{ form: FormData; file: File } | { response: NextResponse }> {
  const invalid = (message: string) => ({ response: json({ error: "invalid_file", message }, 400) });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return invalid("We couldn't read that upload. Please choose a file and try again.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return invalid("Choose an .xlsx or .csv file to upload.");
  const ext = fileExtension(file.name);
  if (ext !== "xlsx" && ext !== "csv") {
    return invalid(ext === "xls" ? "Old .xls files aren't supported. In Excel, choose Save As, then Excel Workbook (.xlsx), and upload that." : "We can read .xlsx and .csv files. Please upload one of those.");
  }
  if (file.size === 0) return invalid("That file is empty. Add your column names and some rows, then try again.");
  if (file.size > MAX_FILE_BYTES) return invalid("That file is larger than 5 MB. Remove unused sheets or rows and try again.");
  return { form, file };
}
