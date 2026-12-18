import { authorizeDataset, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { buildPreview } from "@/lib/data/store";

/** POST /api/datasets/[id]/actions/preview { plan }: what a change would do, without doing it. */
export async function POST(request: Request, ctx: RouteContext<"/api/datasets/[id]/actions/preview">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;

  const body = await readJson(request);
  if (typeof body !== "object" || body === null || !("plan" in body)) return badRequest("Send the change as { plan }.");
  try {
    // buildPreview validates the plan against the dataset's columns (PlanError -> 400).
    const preview = await buildPreview(found.supabase, id, (body as { plan: never }).plan, found.viewer.user.id, {
      dataset: found.dataset,
      rowLimit: found.viewer.limits.rowsPerDataset,
    });
    return json({ preview });
  } catch (e) {
    return errorResponse(e, "actions:preview");
  }
}
