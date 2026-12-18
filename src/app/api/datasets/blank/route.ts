import { authorize, badRequest, errorResponse, json, limitReached, readJson } from "@/lib/data/http";
import { blankSheetSchema, buildBlankColumns } from "@/lib/data/blank";
import { countDatasets, createDatasetFromRows } from "@/lib/data/store";

/** POST /api/datasets/blank { name, columns: [{ label, type }] }: create an empty sheet with the chosen columns. */
export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  const { viewer, supabase } = auth;

  const parsed = blankSheetSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Give the sheet a name and at least one column.");
  const columns = buildBlankColumns(parsed.data.columns);
  if (columns.length === 0) return badRequest("Add at least one column with a name.");

  try {
    const existing = await countDatasets(supabase);
    if (existing >= viewer.limits.datasets) return limitReached("datasets", existing, viewer.limits.datasets);
    const id = await createDatasetFromRows(supabase, {
      ownerId: viewer.user.id,
      name: parsed.data.name,
      sourceFilename: null,
      columns,
      rows: [],
      summary: `Created the blank sheet "${parsed.data.name}"`,
      actor: "user",
    });
    return json({ id }, 201);
  } catch (e) {
    return errorResponse(e, "datasets:blank");
  }
}
