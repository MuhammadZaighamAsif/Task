import { z } from "zod";
import { authorizeDataset, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { removePin, setPinKind } from "@/lib/data/pin-store";
import { PIN_KINDS } from "@/lib/data/pins";

const idSchema = z.uuid();

/** DELETE: unpin a chart. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/datasets/[id]/pins/[pinId]">) {
  const { id, pinId } = await ctx.params;
  if (!idSchema.safeParse(pinId).success) return json({ error: "not_found", message: "We couldn't find that chart." }, 404);
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    await removePin(found.supabase, id, pinId);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "datasets:pins");
  }
}

const patchSchema = z.object({ kind: z.enum(PIN_KINDS).nullable() });

/** PATCH { kind }: remember how the person chose to draw this chart. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/datasets/[id]/pins/[pinId]">) {
  const { id, pinId } = await ctx.params;
  if (!idSchema.safeParse(pinId).success) return json({ error: "not_found", message: "We couldn't find that chart." }, 404);
  const parsed = patchSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Pick one of the chart types.");
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  try {
    await setPinKind(found.supabase, id, pinId, parsed.data.kind);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "datasets:pins");
  }
}
