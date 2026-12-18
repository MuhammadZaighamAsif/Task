import { runHealthCheck } from "@/lib/data/health";
import { authorizeDataset, errorResponse, json, limitReached } from "@/lib/data/http";
import { loadAllRows } from "@/lib/data/store";
import { consumeUsage, refundUsage } from "@/lib/entitlements";

/** POST /api/datasets/[id]/health: deterministic data health check (uses one daily health check). */
export async function POST(_request: Request, ctx: RouteContext<"/api/datasets/[id]/health">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;

  let usage;
  try {
    usage = await consumeUsage(found.viewer, "generation");
  } catch {
    console.error("[health] usage check failed");
    return json({ error: "server_error", message: "We couldn't check your usage. Please try again." }, 500);
  }
  if (!usage.allowed) return limitReached("generation", usage.used, usage.max);

  try {
    const rows = await loadAllRows(found.supabase, id, found.dataset.rowCount);
    const report = runHealthCheck({ datasetId: id, columns: found.dataset.columns, rows });
    return json({ report });
  } catch (e) {
    await refundUsage("generation");
    return errorResponse(e, "health");
  }
}
