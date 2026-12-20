/** Recipes: a prompt a person reuses with the assistant ("Total by month", "Rows missing an email"). Belongs to the person, works on any sheet. */

export const MAX_RECIPES = 30;
export const RECIPE_NAME_MAX = 80;
export const RECIPE_PROMPT_MAX = 2000;

export type Recipe = { id: string; name: string; prompt: string };

/** A short name taken from the prompt's first line, for when the person does not type one. */
export function recipeNameFrom(prompt: string): string {
  const firstLine = prompt.trim().split(/\r?\n/)[0]?.replace(/\s+/g, " ").trim() ?? "";
  if (firstLine.length <= 50) return firstLine || "Recipe";
  const cut = firstLine.lastIndexOf(" ", 49);
  return `${firstLine.slice(0, cut > 20 ? cut : 49)}…`;
}
