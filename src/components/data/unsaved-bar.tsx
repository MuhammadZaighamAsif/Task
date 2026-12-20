"use client";

import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";

/** Floats above the table while edits are waiting to be saved. */
export function UnsavedBar({ count, saving, onSave, onDiscard }: { count: number; saving: boolean; onSave: () => void; onDiscard: () => void }) {
  if (count === 0) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm shadow-lg ring-1 ring-foreground/10 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 lg:bottom-6"
    >
      <p className="font-medium text-foreground tabular-nums">
        {count === 1 ? "1 unsaved change" : `${count.toLocaleString("en-US")} unsaved changes`}
        <span className="ml-2 hidden text-xs font-normal text-muted-foreground pointer-fine:inline">
          <Kbd>Ctrl</Kbd> <Kbd>Z</Kbd> to undo
        </span>
      </p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" onClick={onDiscard} disabled={saving} className="h-11 sm:h-9">
          Discard
        </Button>
        <Button type="button" onClick={onSave} disabled={saving} className="h-11 gap-1.5 sm:h-9">
          {saving ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Save aria-hidden="true" />}
          Save changes
          <Kbd className="hidden border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground pointer-fine:inline-flex">Ctrl S</Kbd>
        </Button>
      </div>
    </div>
  );
}
