import { z } from "zod";
import { authorizeDataset, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { changeAlert, removeAlert } from "@/lib/data/alert-store";

const idSchema = z.uuid();
const NOT_FOUND = { error: "not_found", message: "We couldn't find that alert." } as const;

const patchSchema = z.object({ active: z.boolean().optional(), notifyEmail: z.boolean().optional() });

/** PATCH { active?, notifyEmail? }: switch an alert off and on, or choose whether it emails. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/datasets/[id]/alerts/[alertId]">) {
  const { id, alertId } = await ctx.params;
  if (!idSchema.safeParse(alertId).success) return json(NOT_FOUND, 404);
  const parsed = patchSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("That change couldn't be understood.");
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    await changeAlert(found.supabase, id, alertId, parsed.data);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "datasets:alerts");
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/datasets/[id]/alerts/[alertId]">) {
  const { id, alertId } = await ctx.params;
  if (!idSchema.safeParse(alertId).success) return json(NOT_FOUND, 404);
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    await removeAlert(found.supabase, id, alertId);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "datasets:alerts");
  }
}
