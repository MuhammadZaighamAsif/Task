"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, BellRing, Loader2, Pause, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  ALERT_FILTER_OPS,
  ALERT_METRICS,
  ALERT_OPS,
  ALERT_OP_LABELS,
  MAX_ALERTS,
  buildAlertPlan,
  conditionText,
  defaultAlertName,
  isNumericColumn,
  type AlertOp,
} from "@/lib/data/alerts";
import type { AggregateFn, Column, FilterOp } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { changeAlert, createAlert, deleteAlert, errorMessage, fetchAlerts, type AlertData } from "./api";
import { onDatasetChanged } from "./events";
import { SelectField } from "./field";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

/** Loads the alerts of a sheet and reloads them when its data changes. `reload` can be called after a change. */
function useAlerts(datasetId: string, enabled: boolean) {
  const [alerts, setAlerts] = useState<AlertData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const next = await fetchAlerts(datasetId);
        if (cancelled) return;
        setError(null);
        setAlerts(next);
      } catch (failure) {
        if (!cancelled) setError(errorMessage(failure));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [datasetId, enabled, tick]);

  useEffect(() => (enabled ? onDatasetChanged(datasetId, () => setTick((n) => n + 1)) : undefined), [datasetId, enabled]);

  return { alerts, error, reload: () => setTick((n) => n + 1) };
}

/** A line above the table when something being watched is over its line. Nothing at all when nothing is. */
export function AlertsBanner({ datasetId, onOpen }: { datasetId: string; onOpen: () => void }) {
  const { alerts } = useAlerts(datasetId, true);
  const tripped = (alerts ?? []).filter((a) => a.triggered);
  if (tripped.length === 0) return null;
  const first = tripped[0];
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-foreground">
      <span className="flex min-w-0 items-center gap-2">
        <BellRing aria-hidden="true" className="size-4 shrink-0 text-destructive" />
        <span className="min-w-0">
          <span className="font-medium">{first.name}</span> {conditionText(first.op, first.threshold)}
          {first.value !== null ? ` (now ${number.format(first.value)})` : ""}
          {tripped.length > 1 ? ` and ${tripped.length - 1} more` : ""}
        </span>
      </span>
      <Button type="button" size="sm" variant="outline" onClick={onOpen} className="h-9">
        See alerts
      </Button>
    </div>
  );
}

export function AlertsSheet({ datasetId, columns, open, onOpenChange }: { datasetId: string; columns: Column[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { alerts, error, reload } = useAlerts(datasetId, open);

  async function toggle(alert: AlertData) {
    try {
      await changeAlert(datasetId, alert.id, { active: !alert.active });
      reload();
    } catch (failure) {
      toast.error(errorMessage(failure));
    }
  }

  async function remove(alert: AlertData) {
    try {
      await deleteAlert(datasetId, alert.id);
      toast.success("Alert removed");
      reload();
    } catch (failure) {
      toast.error(errorMessage(failure));
    }
  }

  const full = (alerts?.length ?? 0) >= MAX_ALERTS;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle>Alerts</SheetTitle>
          <SheetDescription>
            Watch a number and get flagged when it crosses a line. It&apos;s checked live whenever you open this sheet, and emailed to you once a day if it trips.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {error ? (
            <p role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
              {error}
            </p>
          ) : alerts === null ? (
            <div role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              Checking…
            </div>
          ) : (
            <>
              {alerts.length === 0 ? <p className="rounded-lg bg-muted px-3 py-3 text-sm text-muted-foreground">No alerts yet. Add one below.</p> : null}
              <ul className="flex flex-col gap-2.5">
                {alerts.map((alert) => (
                  <li key={alert.id} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold" title={alert.name}>
                          {alert.name}
                        </p>
                        <p className="text-xs text-muted-foreground">Flag it when it {conditionText(alert.op, alert.threshold)}</p>
                      </div>
                      <StatusChip alert={alert} />
                    </div>
                    <p className="text-2xl font-semibold tracking-tight tabular-nums">
                      {alert.value === null ? "—" : number.format(alert.value)} <span className="text-xs font-normal text-muted-foreground">now</span>
                    </p>
                    <div className="flex gap-1">
                      <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 px-2 text-muted-foreground" onClick={() => void toggle(alert)}>
                        {alert.active ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
                        {alert.active ? "Pause" : "Resume"}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 px-2 text-muted-foreground" onClick={() => void remove(alert)}>
                        <Trash2 aria-hidden="true" />
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>

              {full ? (
                <p className="text-sm text-muted-foreground">You&apos;ve reached the limit of {MAX_ALERTS} alerts on this sheet. Remove one to add another.</p>
              ) : (
                <NewAlertForm
                  datasetId={datasetId}
                  columns={columns}
                  onCreated={() => {
                    toast.success("Alert added");
                    reload();
                  }}
                />
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function StatusChip({ alert }: { alert: AlertData }) {
  const [label, tone] = !alert.active ? ["Paused", "bg-muted text-muted-foreground"] : alert.triggered ? ["Tripped", "bg-destructive/10 text-destructive"] : ["OK", "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"];
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", tone)}>{label}</span>;
}

function NewAlertForm({ datasetId, columns, onCreated }: { datasetId: string; columns: Column[]; onCreated: () => void }) {
  const numeric = columns.filter(isNumericColumn);
  const [fn, setFn] = useState<AggregateFn>("count");
  const [column, setColumn] = useState(numeric[0]?.key ?? "");
  const [filtering, setFiltering] = useState(false);
  const [filterColumn, setFilterColumn] = useState(columns[0]?.key ?? "");
  const [filterOp, setFilterOp] = useState<FilterOp>("eq");
  const [filterValue, setFilterValue] = useState("");
  const [op, setOp] = useState<AlertOp>("gt");
  const [threshold, setThreshold] = useState("");
  const [email, setEmail] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const metric = ALERT_METRICS.find((m) => m.fn === fn);
  const needsValue = ALERT_FILTER_OPS.find((o) => o.op === filterOp)?.needsValue ?? true;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const built = buildAlertPlan(
      { fn, ...(metric?.needsColumn ? { column } : {}), ...(filtering ? { filter: { column: filterColumn, op: filterOp, value: filterValue } } : {}) },
      columns,
    );
    if (!built.ok) return setFormError(built.error);
    const limit = Number(threshold);
    if (threshold.trim() === "" || !Number.isFinite(limit)) return setFormError("Type the number to compare with.");

    setSaving(true);
    try {
      await createAlert(datasetId, { name: defaultAlertName(built.plan, columns), plan: built.plan, op, threshold: limit, notifyEmail: email });
      setThreshold("");
      setFilterValue("");
      onCreated();
    } catch (failure) {
      setFormError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-3.5">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Plus aria-hidden="true" className="size-4" />
        New alert
      </p>

      <div className="grid gap-1.5">
        <Label htmlFor="alert-metric">Watch</Label>
        <SelectField id="alert-metric" value={fn} onChange={(event) => setFn(event.target.value as AggregateFn)}>
          {ALERT_METRICS.map((m) => (
            <option key={m.fn} value={m.fn} disabled={m.needsColumn && numeric.length === 0}>
              {m.label}
            </option>
          ))}
        </SelectField>
        {metric?.needsColumn ? (
          <SelectField aria-label="Column to measure" value={column} onChange={(event) => setColumn(event.target.value)}>
            {numeric.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </SelectField>
        ) : null}
      </div>

      <div className="grid gap-1.5">
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input type="checkbox" checked={filtering} onChange={(event) => setFiltering(event.target.checked)} className="size-4 accent-primary" />
          Only rows that match a condition
        </label>
        {filtering ? (
          <div className="grid gap-1.5">
            <SelectField aria-label="Column" value={filterColumn} onChange={(event) => setFilterColumn(event.target.value)}>
              {columns.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </SelectField>
            <SelectField aria-label="Condition" value={filterOp} onChange={(event) => setFilterOp(event.target.value as FilterOp)}>
              {ALERT_FILTER_OPS.map((o) => (
                <option key={o.op} value={o.op}>
                  {o.label}
                </option>
              ))}
            </SelectField>
            {needsValue ? <Input aria-label="Value" value={filterValue} onChange={(event) => setFilterValue(event.target.value)} placeholder="Value, e.g. Unpaid" className="h-11 sm:h-8" /> : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="alert-op">Flag it when it</Label>
        <div className="grid grid-cols-[1fr_1fr] gap-2">
          <SelectField id="alert-op" value={op} onChange={(event) => setOp(event.target.value as AlertOp)}>
            {ALERT_OPS.map((o) => (
              <option key={o} value={o}>
                {ALERT_OP_LABELS[o]}
              </option>
            ))}
          </SelectField>
          <Input aria-label="Number to compare with" inputMode="decimal" value={threshold} onChange={(event) => setThreshold(event.target.value)} placeholder="e.g. 1000" className="h-11 sm:h-8" />
        </div>
      </div>

      <label className="flex min-h-9 items-center gap-2 text-sm">
        <input type="checkbox" checked={email} onChange={(event) => setEmail(event.target.checked)} className="size-4 accent-primary" />
        Email me when it trips
      </label>

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={saving} className="h-11 gap-1.5 sm:h-9">
        {saving ? <Loader2 aria-hidden="true" className="animate-spin" /> : <BellRing aria-hidden="true" />}
        Add alert
      </Button>
    </form>
  );
}
