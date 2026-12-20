"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ChevronDown, PinOff } from "lucide-react";
import { GroupsTable, Switchable } from "@/components/copilot/result-view";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { errorMessage, fetchPins, setPinnedKind, unpinChart, type PinnedChartData } from "./api";
import { notifyPinsChanged, onDatasetChanged, onPinsChanged } from "./events";
import { toast } from "sonner";

// The last answer per sheet, so coming back to a sheet shows its charts at once while fresh numbers load.
const remembered = new Map<string, PinnedChartData[]>();
const foldKey = (datasetId: string) => `pinned-charts-folded:${datasetId}`;

/**
 * The charts the person pinned to this sheet, shown above the table. Only the question is stored; the numbers are
 * counted from the live rows each time, so a pinned chart is never out of date. It stays out of the way: nothing is
 * drawn until something is pinned, and the strip folds away with one click.
 */
export function PinnedCharts({ datasetId }: { datasetId: string }) {
  const [pins, setPins] = useState<PinnedChartData[] | null>(() => remembered.get(datasetId) ?? null);
  const [folded, setFolded] = useState(false);

  // Folded or open is remembered per sheet, read after the first paint so the server and browser agree.
  useEffect(() => {
    let value = false;
    try {
      value = window.localStorage.getItem(foldKey(datasetId)) === "1";
    } catch {
      // Storage blocked: start open.
    }
    const frame = window.requestAnimationFrame(() => setFolded(value));
    return () => window.cancelAnimationFrame(frame);
  }, [datasetId]);

  function toggleFold() {
    const next = !folded;
    setFolded(next);
    try {
      window.localStorage.setItem(foldKey(datasetId), next ? "1" : "0");
    } catch {
      // Not remembered; it still folds.
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await fetchPins(datasetId);
        remembered.set(datasetId, next);
        if (!cancelled) setPins(next);
      } catch {
        // Keep showing what we had; the table matters more than this strip.
      }
    }
    void load();
    const stopPins = onPinsChanged(datasetId, () => void load());
    // Editing rows changes the numbers; counting again is one request.
    const stopData = onDatasetChanged(datasetId, () => void load());
    return () => {
      cancelled = true;
      stopPins();
      stopData();
    };
  }, [datasetId]);

  async function unpin(pin: PinnedChartData) {
    const before = pins;
    setPins((current) => (current ?? []).filter((p) => p.id !== pin.id));
    try {
      await unpinChart(datasetId, pin.id);
      notifyPinsChanged(datasetId);
      toast.success("Chart unpinned");
    } catch (error) {
      setPins(before);
      toast.error(errorMessage(error));
    }
  }

  if (!pins || pins.length === 0) return null;

  return (
    <section aria-label="Pinned charts" className="flex flex-col gap-2">
      <button
        type="button"
        onClick={toggleFold}
        aria-expanded={!folded}
        className="flex w-fit items-center gap-1.5 rounded-md px-1 py-0.5 text-sm font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform motion-reduce:transition-none", folded && "-rotate-90")} />
        Pinned charts
        <span className="text-xs font-normal text-muted-foreground tabular-nums">{pins.length}</span>
      </button>
      {folded ? null : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {pins.map((pin) => (
            <article key={pin.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-xs">
              <header className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 truncate text-sm font-semibold" title={pin.title}>
                  {pin.title}
                </h3>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Unpin ${pin.title}`} title="Unpin" onClick={() => void unpin(pin)} className="-mr-1 -mt-1 size-8 shrink-0 text-muted-foreground">
                  <PinOff aria-hidden="true" />
                </Button>
              </header>
              {pin.result ? (
                <Switchable
                  result={pin.result}
                  defaultView="chart"
                  table={<GroupsTable result={pin.result} />}
                  initialKind={pin.kind}
                  onKindChange={(kind) => void setPinnedKind(datasetId, pin.id, kind).catch(() => undefined)}
                />
              ) : (
                <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-3 text-xs text-muted-foreground">
                  <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  This chart used a column that is no longer in the sheet. Unpin it, or pin a new one from Charts.
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
