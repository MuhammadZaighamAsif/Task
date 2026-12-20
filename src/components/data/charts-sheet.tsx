"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, BarChart3, Download, Loader2, Pin, PinOff, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { downloadCsv, GroupsTable, Switchable } from "@/components/copilot/result-view";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { planKey } from "@/lib/data/pins";
import { fetchChartSuggestions, fetchPinnedPlans, errorMessage, pinChart, unpinChart, type ChartCardData, type ChartSuggestions } from "./api";
import { notifyPinsChanged, onDatasetChanged, onPinsChanged, openCopilot } from "./events";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: ChartSuggestions; stale: boolean; /** The AI's picks are still on their way. */ aiPending: boolean }
  | { status: "error"; message: string };

/**
 * "Charts": the charts that suit this sheet, picked by the AI and worked out by code from the real rows. They are
 * loaded when the panel first opens and kept until the data changes, so reopening costs nothing.
 */
export function ChartsSheet({ datasetId, open, onOpenChange }: { datasetId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [state, setState] = useState<State>({ status: "idle" });
  const requested = useRef(0);
  const started = useRef(false);
  /** The pinned charts of this sheet, keyed by their question, so a card can show Pin or Pinned. */
  const [pinned, setPinned] = useState<Map<string, string>>(new Map());

  const loadPinned = useCallback(async () => {
    try {
      const pins = await fetchPinnedPlans(datasetId);
      setPinned(new Map(pins.map((pin) => [planKey(pin.plan), pin.id])));
    } catch {
      // Pinning is a bonus; the charts still work without knowing what is pinned.
    }
  }, [datasetId]);

  useEffect(() => {
    if (!open) return;
    void loadPinned();
    return onPinsChanged(datasetId, () => void loadPinned());
  }, [open, datasetId, loadPinned]);

  async function togglePin(chart: ChartCardData) {
    const key = planKey(chart.plan);
    const existing = pinned.get(key);
    try {
      if (existing) await unpinChart(datasetId, existing);
      else await pinChart(datasetId, { title: chart.title, plan: chart.plan });
      toast.success(existing ? "Chart unpinned" : "Pinned to this sheet");
      notifyPinsChanged(datasetId);
      await loadPinned();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  /**
   * Shows the charts code picked straight away (instant, free), then swaps in the full set once the AI's picks
   * arrive. Only sets state after an answer comes back.
   */
  const run = useCallback(async () => {
    const ticket = ++requested.current;
    const full = fetchChartSuggestions(datasetId, "full");
    full.catch(() => undefined);
    try {
      const quick = await fetchChartSuggestions(datasetId, "auto");
      if (ticket !== requested.current) return;
      setState({ status: "ready", data: quick, stale: false, aiPending: true });
    } catch {
      // The quick set failed; the full one may still arrive.
    }
    try {
      const data = await full;
      if (ticket === requested.current) setState({ status: "ready", data, stale: false, aiPending: false });
    } catch (failure) {
      if (ticket !== requested.current) return;
      setState((current) =>
        current.status === "ready"
          ? { ...current, aiPending: false, data: { ...current.data, note: "The AI's picks couldn't load. These come from your data directly." } }
          : { status: "error", message: errorMessage(failure) },
      );
    }
  }, [datasetId]);

  /** Fetches again after the person asked for it. */
  const load = useCallback(() => {
    setState({ status: "loading" });
    void run();
  }, [run]);

  // Fetch the first time the panel opens (once, even if React runs the effect twice, so it costs one AI message).
  useEffect(() => {
    if (!open || started.current) return;
    started.current = true;
    void run();
  }, [open, run]);

  // New data means the charts may no longer match; say so instead of silently spending another AI message.
  useEffect(
    () => onDatasetChanged(datasetId, () => setState((current) => (current.status === "ready" ? { ...current, stale: true } : current))),
    [datasetId],
  );

  const busy = state.status === "loading";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-xl">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle>Charts</SheetTitle>
          <SheetDescription>The charts that help most for this sheet. The AI chooses them, and every number is counted from your rows.</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {state.status === "ready" && state.stale ? (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm">
              <span>Your data changed since these were made.</span>
              <Button type="button" size="sm" variant="outline" onClick={() => load()} className="h-9">
                Update charts
              </Button>
            </div>
          ) : null}

          {busy || state.status === "idle" ? <Loading /> : null}

          {state.status === "error" ? (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
              <p className="flex items-center gap-2 font-medium text-destructive">
                <AlertCircle aria-hidden="true" className="size-4" />
                {state.message}
              </p>
              <Button type="button" variant="outline" onClick={() => load()}>
                Try again
              </Button>
            </div>
          ) : null}

          {state.status === "ready" ? (
            <>
              {state.aiPending ? (
                <p role="status" className="flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-sm text-muted-foreground">
                  <Loader2 aria-hidden="true" className="size-4 animate-spin text-primary" />
                  Adding the AI&apos;s picks…
                </p>
              ) : null}
              {state.data.note ? <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{state.data.note}</p> : null}
              {state.data.charts.map((chart) => (
                <ChartCard key={chart.id} chart={chart} pinned={pinned.has(planKey(chart.plan))} onTogglePin={() => void togglePin(chart)} />
              ))}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 gap-1.5 sm:h-9"
                  onClick={() => {
                    onOpenChange(false);
                    openCopilot("Show a chart of ");
                  }}
                >
                  <Sparkles aria-hidden="true" />
                  Ask for a different chart
                </Button>
                <Button type="button" variant="ghost" className="h-11 gap-1.5 text-muted-foreground sm:h-9" onClick={() => load()} disabled={busy || state.aiPending}>
                  <RefreshCw aria-hidden="true" className={cn(busy && "animate-spin")} />
                  Suggest again
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Loading() {
  return (
    <div role="status" className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-12 text-center">
      <Loader2 aria-hidden="true" className="size-6 animate-spin text-primary" />
      <p className="text-sm font-medium">Looking at your columns…</p>
      <p className="text-xs text-muted-foreground">Picking the charts that say the most about this sheet.</p>
    </div>
  );
}

function ChartCard({ chart, pinned, onTogglePin }: { chart: ChartCardData; pinned: boolean; onTogglePin: () => void }) {
  return (
    <article className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-border bg-card p-3.5 shadow-xs">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <BarChart3 aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <span className="truncate">{chart.title}</span>
          </h3>
          {chart.reason ? <p className="mt-0.5 text-xs text-muted-foreground">{chart.reason}</p> : null}
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
            chart.source === "ai" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
          )}
        >
          {chart.source === "ai" ? "AI pick" : "From your data"}
        </span>
      </header>
      <Switchable result={chart.result} defaultView="chart" table={<GroupsTable result={chart.result} />} />
      <div className="flex flex-wrap items-center gap-1">
        <Button type="button" variant={pinned ? "secondary" : "outline"} size="sm" className="h-9 gap-1.5 px-2.5" onClick={onTogglePin} aria-pressed={pinned}>
          {pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
          {pinned ? "Unpin from sheet" : "Pin to sheet"}
        </Button>
        <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 px-2 text-muted-foreground" onClick={() => downloadCsv(chart.result)}>
          <Download aria-hidden="true" />
          Download CSV
        </Button>
      </div>
    </article>
  );
}
