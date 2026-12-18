import { authorizeDataset, errorResponse, json } from "@/lib/data/http";
import { undoChange } from "@/lib/data/store";

/** POST /api/datasets/[id]/changes/[changeId]/undo: put a change back (409 if already undone). */
export async function POST(_request: Request, ctx: RouteContext<"/api/datasets/[id]/changes/[changeId]/undo">) {
  const { id, changeId } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    const result = await undoChange(found.supabase, { ownerId: found.viewer.user.id, datasetId: id, changeId });
    return json(result);
  } catch (e) {
    return errorResponse(e, "changes:undo");
  }
}
