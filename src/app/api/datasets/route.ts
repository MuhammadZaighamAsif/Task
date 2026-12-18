import { z } from "zod";
import { authorize, errorResponse, json, badRequest } from "@/lib/data/http";
import { readUploadedFile, reserveImport, saveParsedSheets } from "@/lib/data/import-sheets";
import { parseSelectedSheets } from "@/lib/data/parse";
import { listDatasets } from "@/lib/data/store";
import { refundUsage } from "@/lib/entitlements";

export const maxDuration = 60;

/** GET /api/datasets: the signed-in user's datasets, newest first. */
export async function GET() {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  try {
    return json({ datasets: await listDatasets(auth.supabase) });
  } catch (e) {
    return errorResponse(e, "datasets:list");
  }
}

/** Sheet names to import: repeated `sheet` form fields. Empty means the first sheet, as before. */
const sheetsSchema = z.array(z.string().min(1).max(200)).max(100);

/**
 * POST /api/datasets: multipart `file` (.xlsx / .csv, up to 5 MB) becomes a new
 * dataset. For a workbook, repeated `sheet` fields pick which sheets to import
 * (one dataset each); with none, the first sheet is imported.
 */
export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  const { viewer, supabase } = auth;

  const upload = await readUploadedFile(request);
  if ("response" in upload) return upload.response;
  const { form, file } = upload;

  const sheetFields = sheetsSchema.safeParse(form.getAll("sheet").filter((v): v is string => typeof v === "string" && v.length > 0));
  if (!sheetFields.success) return badRequest("Choose which sheets to import and try again.");
  const sheets = [...new Set(sheetFields.data)];

  // One usage unit and one capacity check cover the whole import, whatever the sheet count.
  const stop = await reserveImport(auth, Math.max(1, sheets.length), "datasets:upload");
  if (stop) return stop;

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const results = await parseSelectedSheets({ filename: file.name, bytes, maxRows: viewer.limits.rowsPerDataset, sheets });
    const { datasets, skipped } = await saveParsedSheets(supabase, {
      ownerId: viewer.user.id,
      filename: file.name,
      results,
      multiple: sheets.length > 1,
    });
    return json({ id: datasets[0].id, datasets, skipped }, 201);
  } catch (e) {
    await refundUsage("regeneration");
    return errorResponse(e, "datasets:upload");
  }
}
