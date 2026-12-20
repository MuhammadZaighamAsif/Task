import { z } from "zod";
import { authorizeDataset, badRequest, errorResponse, json, limitReached, readJson } from "@/lib/data/http";
import { DEFAULT_BLANK_COLUMNS, MAX_BLANK_COLUMNS, buildBlankColumns } from "@/lib/data/blank";
import { addTab, countDatasets } from "@/lib/data/store";
import { COLUMN_TYPES } from "@/lib/data/types";

const addTabSchema = z.object({
  name: z.string().trim().min(1, "Give the tab a name.").max(120),
  columns: z
    .array(z.object({ label: z.string().trim().max(80), type: z.enum(COLUMN_TYPES) }))
    .min(1)
    .max(MAX_BLANK_COLUMNS)
    .optional(),
});

/**
 * POST /api/datasets/[id]/tabs { name, columns? }: add an empty tab next to this spreadsheet. A tab is a
 * spreadsheet of its own, so it counts toward the plan's spreadsheet limit.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/datasets/[id]/tabs">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  const { viewer, supabase } = found;

  const parsed = addTabSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Give the tab a name.");
  const columns = buildBlankColumns(parsed.data.columns ?? DEFAULT_BLANK_COLUMNS);
  if (columns.length === 0) return badRequest("Add at least one column with a name.");

  try {
    const existing = await countDatasets(supabase);
    if (existing >= viewer.limits.datasets) return limitReached("datasets", existing, viewer.limits.datasets);
    const tab = await addTab(supabase, { ownerId: viewer.user.id, datasetId: id, name: parsed.data.name, columns });
    return json({ tab }, 201);
  } catch (e) {
    return errorResponse(e, "datasets:tabs");
  }
}
