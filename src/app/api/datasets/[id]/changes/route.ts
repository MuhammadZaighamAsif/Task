import { authorizeDataset, errorResponse, json } from "@/lib/data/http";
import { listChanges } from "@/lib/data/store";

const FREE_HISTORY = 10;
const PRO_HISTORY = 200;

/** GET /api/datasets/[id]/changes: newest first (Free: last 10, Pro: last 200). */
export async function GET(_request: Request, ctx: RouteContext<"/api/datasets/[id]/changes">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    const changes = await listChanges(found.supabase, id, found.viewer.limits.proFeatures ? PRO_HISTORY : FREE_HISTORY);
    return json({ changes });
  } catch (e) {
    return errorResponse(e, "changes:list");
  }
}
