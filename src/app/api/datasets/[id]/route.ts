import { z } from "zod";
import { authorize, authorizeDataset, authorizeDatasetRead, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { deleteDataset, renameTab, updateDataset } from "@/lib/data/store";
import { COLUMN_TYPES } from "@/lib/data/types";

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    /** The label of a tab (see renameTab); the spreadsheet's own name and address stay. */
    tabName: z.string().trim().min(1).max(120).optional(),
    columns: z
      .array(z.object({
          key: z.string().min(1).max(60),
          label: z.string().trim().min(1).max(80),
          type: z.enum(COLUMN_TYPES),
          currency: z.string().regex(/^[A-Z]{3}$/).optional(),
        }))
      .min(1)
      .max(100)
      .optional(),
  })
  .refine((v) => v.name !== undefined || v.columns !== undefined || v.tabName !== undefined, { message: "Nothing to update." });

/** GET /api/datasets/[id] */
export async function GET(_request: Request, ctx: RouteContext<"/api/datasets/[id]">) {
  const { id } = await ctx.params;
  const found = await authorizeDatasetRead(id);
  if (!found.ok) return found.response;
  return json({ dataset: found.dataset });
}

/** PATCH /api/datasets/[id] { name?, columns? }: rename the sheet, or rename, retype, add or remove columns. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/datasets/[id]">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;

  const parsed = patchSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Send a new name and/or the list of columns with their names and types.");
  try {
    if (parsed.data.tabName !== undefined) {
      const dataset = await renameTab(found.supabase, { ownerId: found.viewer.user.id, datasetId: id, name: parsed.data.tabName });
      return json({ dataset });
    }
    const dataset = await updateDataset(found.supabase, {
      ownerId: found.viewer.user.id,
      datasetId: id,
      name: parsed.data.name,
      columns: parsed.data.columns,
    });
    return json({ dataset });
  } catch (e) {
    return errorResponse(e, "datasets:patch");
  }
}

/** DELETE /api/datasets/[id]: removes the dataset, its rows and its change history. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/datasets/[id]">) {
  const { id } = await ctx.params;
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  try {
    await deleteDataset(auth.supabase, id);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "datasets:delete");
  }
}
