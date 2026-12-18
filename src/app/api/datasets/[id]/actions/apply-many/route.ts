import { applyManyBodySchema, applyPlansSequentially } from "@/lib/data/apply-many";
import { authorizeDataset, badRequest, errorResponse, json, limitReached, readJson } from "@/lib/data/http";
import { applyAction } from "@/lib/data/store";

/**
 * POST /api/datasets/[id]/actions/apply-many { plans }: apply up to 20 confirmed changes in order
 * ("Fix all"). Pro only, enforced here. Each plan goes through the same `applyAction` as a single
 * change (validated again, logged, undoable); the first real failure stops the run and reports
 * what was already applied.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/datasets/[id]/actions/apply-many">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;

  // Never trust the client for the plan: the viewer's plan is read on the server.
  if (!found.viewer.limits.proFeatures) return limitReached("pro_feature");

  const parsed = applyManyBodySchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Send between 1 and 20 changes as { plans }.");

  try {
    const result = await applyPlansSequentially(
      parsed.data.plans,
      async (plan, index) =>
        applyAction(found.supabase, {
          ownerId: found.viewer.user.id,
          datasetId: id,
          plan: plan as never,
          actor: "user",
          // Reuse the dataset we already read for the first plan only: row counts move after that.
          ...(index === 0 ? { dataset: found.dataset } : {}),
          rowLimit: found.viewer.limits.rowsPerDataset,
        }),
      (error) => console.error("[actions:apply-many]", error instanceof Error ? error.message : error),
    );
    if (result.failure) return json({ error: "apply_stopped", message: result.summary, ...result }, 422);
    return json(result);
  } catch (e) {
    return errorResponse(e, "actions:apply-many");
  }
}
