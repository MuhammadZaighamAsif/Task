import { authorizeDataset, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { applyAction } from "@/lib/data/store";

/**
 * POST /api/datasets/[id]/actions/apply { plan, actor?, expect? }: apply a confirmed change (logged, undoable).
 * `expect` is the preview's fingerprint: if the data no longer gives the same preview the answer is 409 `stale_preview`.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/datasets/[id]/actions/apply">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;

  const body = await readJson(request);
  if (typeof body !== "object" || body === null || !("plan" in body)) return badRequest("Send the change as { plan }.");
  const actorRaw = (body as { actor?: unknown }).actor;
  if (actorRaw !== undefined && actorRaw !== "user" && actorRaw !== "assistant") return badRequest("The actor should be \"user\" or \"assistant\".");

  const expectRaw = (body as { expect?: unknown }).expect;
  if (expectRaw !== undefined && (typeof expectRaw !== "string" || expectRaw.length === 0 || expectRaw.length > 100)) return badRequest("The preview reference isn't valid.");

  try {
    const result = await applyAction(found.supabase, {
      ownerId: found.viewer.user.id,
      datasetId: id,
      plan: (body as { plan: never }).plan,
      actor: actorRaw ?? "user",
      ...(typeof expectRaw === "string" ? { expectFingerprint: expectRaw } : {}),
      dataset: found.dataset,
      rowLimit: found.viewer.limits.rowsPerDataset,
    });
    return json(result);
  } catch (e) {
    return errorResponse(e, "actions:apply");
  }
}
