import { authorizeDataset, errorResponse, json } from "@/lib/data/http";
import { sharePath } from "@/lib/data/share";
import { disableShare, enableShare, getShareToken } from "@/lib/data/share-store";

/**
 * The read-only share link of one spreadsheet. Only the owner can see or change it (row-level security
 * makes anyone else's spreadsheet a 404). The link itself is served by /s/<token>.
 *
 * GET     { shared, path }  whether it is shared, and the address if so
 * POST    { shared, path }  turn sharing on (keeps the same address if already on)
 * DELETE  { shared: false } turn sharing off; the old address stops working for good
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/datasets/[id]/share">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    const token = await getShareToken(found.supabase, id);
    return json(token ? { shared: true, path: sharePath(token) } : { shared: false });
  } catch (e) {
    return errorResponse(e, "datasets:share");
  }
}

export async function POST(_request: Request, ctx: RouteContext<"/api/datasets/[id]/share">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    const token = await enableShare(found.supabase, found.viewer.user.id, id);
    return json({ shared: true, path: sharePath(token) });
  } catch (e) {
    return errorResponse(e, "datasets:share");
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/datasets/[id]/share">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    await disableShare(found.supabase, id);
    return json({ shared: false });
  } catch (e) {
    return errorResponse(e, "datasets:share");
  }
}
