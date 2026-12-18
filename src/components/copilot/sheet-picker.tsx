"use client";

import { useEffect, useId, useState } from "react";
import { Check, Layers, Loader2, Plus, X } from "lucide-react";
import type { Column, DatasetSummary } from "@/lib/data/types";
import { COPILOT_LIMITS } from "@/lib/ai/data-copilot";
import { cn } from "@/lib/utils";

/** What the panel needs to remember about a picked sheet. */
export type SheetChoice = { id: string; name: string; columns: Column[] };

type Listing = { status: "idle" } | { status: "loading" } | { status: "error" } | { status: "ready"; sheets: SheetChoice[] };

function toChoice(value: unknown): SheetChoice | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Partial<DatasetSummary>;
  if (typeof v.id !== "string" || typeof v.name !== "string" || !Array.isArray(v.columns)) return null;
  return { id: v.id, name: v.name, columns: v.columns };
}

/**
 * "Also use another sheet": lets the person add up to two of their other
 * spreadsheets to one question, so the assistant can compare them with the open
 * one. The list is read lazily (only when the picker is opened).
 */
export function SheetPicker({
  currentId,
  selected,
  onChange,
  disabled,
}: {
  currentId: string;
  selected: readonly SheetChoice[];
  onChange: (next: SheetChoice[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [listing, setListing] = useState<Listing>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);
  const panelId = useId();
  const full = selected.length >= COPILOT_LIMITS.maxExtraSheets;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch when the list is opened; state is set from the response
    setListing({ status: "loading" });
    fetch("/api/datasets", { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<unknown>) : Promise.reject(new Error("list failed"))))
      .then((body) => {
        const raw = typeof body === "object" && body !== null ? (body as { datasets?: unknown }).datasets : null;
        const sheets = (Array.isArray(raw) ? raw : []).map(toChoice).filter((s): s is SheetChoice => s !== null && s.id !== currentId);
        setListing({ status: "ready", sheets });
      })
      .catch(() => {
        if (!controller.signal.aborted) setListing({ status: "error" });
      });
    return () => controller.abort();
  }, [open, currentId, attempt]);

  function toggle(sheet: SheetChoice) {
    if (selected.some((s) => s.id === sheet.id)) onChange(selected.filter((s) => s.id !== sheet.id));
    else if (!full) onChange([...selected, sheet]);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          disabled={disabled}
          aria-expanded={open}
          aria-controls={panelId}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 lg:h-8"
        >
          <Layers className="size-3.5 text-muted-foreground" aria-hidden />
          Also use another sheet
        </button>
        {selected.map((sheet) => (
          <span
            key={sheet.id}
            className="inline-flex h-11 max-w-full items-center gap-1 rounded-lg bg-primary/10 pr-1 pl-2.5 text-xs font-medium text-foreground lg:h-8"
          >
            <span className="truncate" title={sheet.name}>
              {sheet.name}
            </span>
            <button
              type="button"
              onClick={() => onChange(selected.filter((s) => s.id !== sheet.id))}
              disabled={disabled}
              aria-label={`Stop using ${sheet.name}`}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 lg:size-6"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
      </div>

      {open ? (
        <div id={panelId} className="rounded-lg border border-border bg-background p-1.5">
          {listing.status === "loading" || listing.status === "idle" ? (
            <p className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground" role="status">
              <Loader2 className="size-3.5 motion-safe:animate-spin" aria-hidden />
              Loading your sheets…
            </p>
          ) : listing.status === "error" ? (
            <p className="flex flex-wrap items-center gap-2 px-2 py-2 text-xs text-muted-foreground" role="alert">
              We couldn&apos;t load your sheets.
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="font-medium text-foreground underline underline-offset-4">
                Try again
              </button>
            </p>
          ) : listing.sheets.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">You don&apos;t have another sheet yet. Upload one to compare it with this one.</p>
          ) : (
            <>
              <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
                Pick up to {COPILOT_LIMITS.maxExtraSheets}. I can compare them with this sheet but never change them.
              </p>
              <ul className="flex max-h-44 flex-col overflow-y-auto overscroll-contain">
                {listing.sheets.map((sheet) => {
                  const checked = selected.some((s) => s.id === sheet.id);
                  const blocked = !checked && full;
                  return (
                    <li key={sheet.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        disabled={blocked || disabled}
                        onClick={() => toggle(sheet)}
                        className={cn(
                          "flex h-11 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 lg:h-9",
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "flex size-4 shrink-0 items-center justify-center rounded border",
                            checked ? "border-primary bg-primary text-primary-foreground" : "border-input",
                          )}
                        >
                          {checked ? <Check className="size-3" /> : blocked ? null : <Plus className="size-3 text-muted-foreground" />}
                        </span>
                        <span className="min-w-0 flex-1 truncate" title={sheet.name}>
                          {sheet.name}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
