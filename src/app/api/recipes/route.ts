import { z } from "zod";
import { authorize, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { addRecipe, listRecipes } from "@/lib/data/recipe-store";
import { MAX_RECIPES, RECIPE_NAME_MAX, RECIPE_PROMPT_MAX, recipeNameFrom } from "@/lib/data/recipes";

/** GET /api/recipes: the signed-in person's saved prompts. */
export async function GET() {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  try {
    return json({ recipes: await listRecipes(auth.supabase) });
  } catch (e) {
    return errorResponse(e, "recipes");
  }
}

const createSchema = z.object({
  name: z.string().trim().max(RECIPE_NAME_MAX).optional(),
  prompt: z.string().trim().min(1, "Type the prompt to save.").max(RECIPE_PROMPT_MAX, `A recipe can be up to ${RECIPE_PROMPT_MAX} characters.`),
});

/** POST { prompt, name? }: save a prompt. The name defaults to its first words. */
export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  const parsed = createSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "That recipe couldn't be saved.");
  try {
    const existing = await listRecipes(auth.supabase);
    const same = existing.find((r) => r.prompt === parsed.data.prompt);
    if (same) return json({ recipe: same });
    if (existing.length >= MAX_RECIPES) {
      return json({ error: "recipe_limit", message: `You can save up to ${MAX_RECIPES} recipes. Remove one first.` }, 409);
    }
    const recipe = await addRecipe(auth.supabase, auth.viewer.user.id, {
      name: parsed.data.name || recipeNameFrom(parsed.data.prompt),
      prompt: parsed.data.prompt,
    });
    return json({ recipe }, 201);
  } catch (e) {
    return errorResponse(e, "recipes");
  }
}
