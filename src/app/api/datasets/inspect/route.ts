import { authorize, errorResponse, json, limitReached } from "@/lib/data/http";
import { readUploadedFile } from "@/lib/data/import-sheets";
import { inspectSpreadsheet } from "@/lib/data/parse";
import { countDatasets } from "@/lib/data/store";
import { getUsageToday } from "@/lib/entitlements";

export const maxDuration = 60;

/**
 * POST /api/datasets/inspect: multipart `file`. Lists the sheets in a workbook
 * (name, rows, columns, first rows) so the person can choose which to import.
 * Parses in memory only: nothing is stored and no usage is consumed. It also
 * returns the plan's room, so the picker can explain what fits. When today's file
 * imports are already used up it stops here with the same 402 the import would give,
 * so nobody waits for a file to be read that could not be imported.
 */
export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  const { viewer, supabase } = auth;

  try {
    const { used, max } = (await getUsageToday(viewer)).regeneration;
    if (used >= max) return limitReached("regeneration", used, max);
  } catch (e) {
    return errorResponse(e, "datasets:inspect:usage");
  }

  const upload = await readUploadedFile(request);
  if ("response" in upload) return upload.response;

  try {
    const bytes = new Uint8Array(await upload.file.arrayBuffer());
    const sheets = await inspectSpreadsheet({ filename: upload.file.name, bytes });
    const existing = await countDatasets(supabase);
    return json({
      sheets,
      capacity: { remaining: Math.max(0, viewer.limits.datasets - existing), limit: viewer.limits.datasets },
      rowLimit: viewer.limits.rowsPerDataset,
    });
  } catch (e) {
    return errorResponse(e, "datasets:inspect");
  }
}
