import { z } from "zod";
import { ImportError } from "@/lib/data/errors";
import {
  BAD_LINK_MESSAGE,
  fetchGoogleSheetCsv,
  normalizeGid,
  parseGoogleSheetsUrl,
  SheetsFetchError,
} from "@/lib/data/google-sheets";
import { authorize, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { reserveImport, saveParsedSheets } from "@/lib/data/import-sheets";
import { parseSelectedSheets } from "@/lib/data/parse";
import { refundUsage } from "@/lib/entitlements";

export const maxDuration = 60;

// `sheet` is the tab id (gid) to import; without it the link's own #gid, or the first tab, is used.
const bodySchema = z.object({ url: z.string().min(1).max(2048), sheet: z.string().max(20).optional() });

/**
 * POST /api/datasets/import-url { url, sheet? }: import a Google Sheet shared as
 * "Anyone with the link can view". The pasted URL is never fetched: only the
 * spreadsheet id is taken from it (see google-sheets.ts).
 */
export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  const { viewer, supabase } = auth;

  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Paste the link to your Google Sheet.");
  const link = parseGoogleSheetsUrl(parsed.data.url);
  if (!link) return json({ error: "invalid_link", message: BAD_LINK_MESSAGE }, 400);
  if (parsed.data.sheet !== undefined && parsed.data.sheet !== "") {
    const gid = normalizeGid(parsed.data.sheet);
    if (!gid) return badRequest("That tab isn't valid. Use the number after gid= in the sheet's address.");
    link.gid = gid;
  }

  const stop = await reserveImport(auth, 1, "datasets:import-url");
  if (stop) return stop;

  try {
    let fetched;
    try {
      fetched = await fetchGoogleSheetCsv(link);
    } catch (e) {
      if (e instanceof SheetsFetchError) throw new ImportError("unreachable_link", e.message);
      throw e;
    }
    const filename = fetched.filename ?? "Google Sheet.csv";
    const results = await parseSelectedSheets({ filename, bytes: fetched.bytes, maxRows: viewer.limits.rowsPerDataset });
    const { datasets, skipped } = await saveParsedSheets(supabase, {
      ownerId: viewer.user.id,
      filename,
      results,
      multiple: false,
    });
    return json({ id: datasets[0].id, datasets, skipped }, 201);
  } catch (e) {
    await refundUsage("regeneration");
    return errorResponse(e, "datasets:import-url");
  }
}
