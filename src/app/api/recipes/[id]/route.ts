import { z } from "zod";
import { authorize, errorResponse, json } from "@/lib/data/http";
import { removeRecipe } from "@/lib/data/recipe-store";

/** DELETE /api/recipes/[id]: remove a saved prompt (row-level security makes anyone else's a no-op). */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/recipes/[id]">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return json({ error: "not_found", message: "We couldn't find that recipe." }, 404);
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  try {
    await removeRecipe(auth.supabase, id);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "recipes");
  }
}
