"use client";

import { useEffect, useState } from "react";
import { BookmarkPlus, Loader2, NotebookText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteRecipe, errorMessage, fetchRecipes, saveRecipe } from "@/components/data/api";
import { MAX_RECIPES, type Recipe } from "@/lib/data/recipes";

/**
 * Recipes: prompts the person reuses. Pick one to put it in the message box (to edit or send), or save what they
 * have typed. They belong to the person and work on any sheet, so "Total by month" is one click everywhere.
 */
export function RecipesButton({ draft, disabled, onUse }: { draft: string; disabled?: boolean; onUse: (prompt: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground shadow-xs outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 lg:min-h-8"
      >
        <NotebookText aria-hidden="true" className="size-3.5" />
        Recipes
      </button>
      {open ? (
        <RecipesDialog
          draft={draft}
          onClose={() => setOpen(false)}
          onUse={(prompt) => {
            setOpen(false);
            onUse(prompt);
          }}
        />
      ) : null}
    </>
  );
}

function RecipesDialog({ draft, onClose, onUse }: { draft: string; onClose: () => void; onUse: (prompt: string) => void }) {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const text = draft.trim();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await fetchRecipes();
        if (!cancelled) setRecipes(list);
      } catch (error) {
        if (!cancelled) setLoadError(errorMessage(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const alreadySaved = recipes?.some((r) => r.prompt === text) ?? false;

  async function save() {
    setSaving(true);
    try {
      const recipe = await saveRecipe(text);
      setRecipes((current) => (current && !current.some((r) => r.id === recipe.id) ? [...current, recipe] : current));
      toast.success("Saved as a recipe");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function remove(recipe: Recipe) {
    const before = recipes;
    setRecipes((current) => (current ?? []).filter((r) => r.id !== recipe.id));
    try {
      await deleteRecipe(recipe.id);
    } catch (error) {
      setRecipes(before);
      toast.error(errorMessage(error));
    }
  }

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[85vh] gap-3 overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Recipes</DialogTitle>
          <DialogDescription>Prompts you use again and again. They work on any of your sheets.</DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-dashed border-border p-3">
          {text ? (
            <>
              <p className="line-clamp-3 text-sm text-foreground">{text}</p>
              <Button type="button" variant="outline" size="sm" className="mt-2 h-9 gap-1.5" onClick={() => void save()} disabled={saving || alreadySaved || recipes === null}>
                {saving ? <Loader2 aria-hidden="true" className="animate-spin" /> : <BookmarkPlus aria-hidden="true" />}
                {alreadySaved ? "Already saved" : "Save this as a recipe"}
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Type a question in the message box, then open Recipes to save it.</p>
          )}
        </div>

        {loadError ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {loadError}
          </p>
        ) : recipes === null ? (
          <div role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            Loading…
          </div>
        ) : recipes.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">No recipes yet.</p>
        ) : (
          <ul className="flex flex-col gap-1.5" aria-label="Saved recipes">
            {recipes.map((recipe) => (
              <li key={recipe.id} className="flex items-center gap-1 rounded-lg border border-border bg-background pr-1">
                <button
                  type="button"
                  onClick={() => onUse(recipe.prompt)}
                  title={recipe.prompt}
                  className="min-h-11 min-w-0 flex-1 rounded-lg px-3 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="block truncate font-medium">{recipe.name}</span>
                  {recipe.prompt !== recipe.name ? <span className="block truncate text-xs text-muted-foreground">{recipe.prompt}</span> : null}
                </button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete recipe ${recipe.name}`} title="Delete" onClick={() => void remove(recipe)} className="size-9 shrink-0 text-muted-foreground">
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {recipes && recipes.length >= MAX_RECIPES ? <p className="text-xs text-muted-foreground">You&apos;ve reached the limit of {MAX_RECIPES} recipes.</p> : null}
      </DialogContent>
    </Dialog>
  );
}
