import { z } from "zod";
import { ROW_ID_COLUMN } from "@/lib/data/engine";
import { NothingToChangeError } from "@/lib/data/errors";
import { authorizeDataset, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { rowDataSchema } from "@/lib/data/schemas";
import { applyActionDetailed, getRow } from "@/lib/data/store";
import type { DataRow, Where } from "@/lib/data/types";

const bodySchema = z.object({ data: rowDataSchema.refine((d) => Object.keys(d).length > 0, { message: "No changes." }) });

function onlyRow(rowId: string): Where {
  return { filters: [{ column: ROW_ID_COLUMN, op: "eq", value: rowId }], match: "all" };
}

/** PATCH /api/datasets/[id]/rows/[rowId] { data }: change some cells of one row (logged, undoable). */
export async function PATCH(request: Request, ctx: RouteContext<"/api/datasets/[id]/rows/[rowId]">) {
  const { id, rowId } = await ctx.params;
  // The row is read at the same time as the ownership check (one round trip, not two).
  const found = await authorizeDataset(id, (db) => getRow(db, id, rowId));
  if (!found.ok) return found.response;

  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Send the cells to change as { data: { column: value } }.");
  try {
    const current = found.extra;
    if (!current) return json({ error: "not_found", message: "We couldn't find that row." }, 404);
    try {
      const result = await applyActionDetailed(found.supabase, {
        ownerId: found.viewer.user.id,
        datasetId: id,
        plan: { kind: "update", where: onlyRow(rowId), set: parsed.data.data },
        actor: "user",
        dataset: found.dataset,
        rows: [current],
      });
      // The change record holds the row as stored, so it is not read back.
      const after = result.changes[0]?.after;
      const row: DataRow = after ? { ...current, data: after, updatedAt: new Date().toISOString() } : current;
      return json({ row, changeId: result.changeId });
    } catch (e) {
      // Saving the values the row already has is not an error; there is just no change to log.
      if (e instanceof NothingToChangeError) return json({ row: current, changeId: null });
      throw e;
    }
  } catch (e) {
    return errorResponse(e, "rows:update");
  }
}

/** DELETE /api/datasets/[id]/rows/[rowId] (logged, undoable). */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/datasets/[id]/rows/[rowId]">) {
  const { id, rowId } = await ctx.params;
  const found = await authorizeDataset(id, (db) => getRow(db, id, rowId));
  if (!found.ok) return found.response;
  try {
    const current = found.extra;
    if (!current) return json({ error: "not_found", message: "We couldn't find that row." }, 404);
    const result = await applyActionDetailed(found.supabase, {
      ownerId: found.viewer.user.id,
      datasetId: id,
      plan: { kind: "delete", where: onlyRow(rowId) },
      actor: "user",
      dataset: found.dataset,
      rows: [current],
    });
    return json({ ok: true, changeId: result.changeId });
  } catch (e) {
    return errorResponse(e, "rows:delete");
  }
}
