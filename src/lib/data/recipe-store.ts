import "server-only";

import type { Recipe } from "./recipes";
import type { Db } from "./store";

const COLUMNS = "id, name, prompt";

/** The person's recipes, oldest first. RLS limits this to their own. */
export async function listRecipes(db: Db): Promise<Recipe[]> {
  const { data, error } = await db.from("recipes").select(COLUMNS).order("created_at", { ascending: true });
  if (error) throw new Error(`recipes list failed: ${error.message}`);
  return (data ?? []) as Recipe[];
}

export async function addRecipe(db: Db, ownerId: string, input: { name: string; prompt: string }): Promise<Recipe> {
  const { data, error } = await db.from("recipes").insert({ owner_id: ownerId, name: input.name, prompt: input.prompt }).select(COLUMNS).single();
  if (error) throw new Error(`recipe create failed: ${error.message}`);
  return data as Recipe;
}

export async function removeRecipe(db: Db, id: string): Promise<void> {
  const { error } = await db.from("recipes").delete().eq("id", id);
  if (error) throw new Error(`recipe remove failed: ${error.message}`);
}
