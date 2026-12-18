"use client";

import { Briefcase, Loader2, Plus, Package, Receipt, ShoppingCart, Target, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SAMPLE_OPTIONS } from "./sample-options";
import { useDatasetCreation, type CreationState } from "./use-dataset-creation";

const ICONS: Record<(typeof SAMPLE_OPTIONS)[number]["icon"], LucideIcon> = { Users, Package, Receipt, ShoppingCart, Briefcase, Target };

export function SampleCards({
  state,
  disabled,
  onPick,
  onBlank,
}: {
  state: CreationState;
  disabled: boolean;
  onPick: (sampleId: string) => void;
  onBlank: () => void;
}) {
  return (
    <section aria-labelledby="samples-title" className="flex flex-col gap-3">
      <div>
        <h2 id="samples-title" className="text-sm font-semibold text-foreground">
          Or start with one of our sheets
        </h2>
        <p className="text-sm text-muted-foreground">No file handy? Pick a ready-made sheet with realistic example data. It counts as one of your spreadsheets.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li className="flex items-start gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Plus aria-hidden="true" className="size-5" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-foreground">Blank sheet</p>
              <p className="text-sm text-muted-foreground">Start from scratch: name it, choose your own columns and add rows by hand or with the assistant.</p>
            </div>
            <Button variant="outline" disabled={disabled} onClick={onBlank} className="h-11 self-start sm:h-9">
              {state.kind === "blank" ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
              {state.kind === "blank" ? "Creating…" : "Create a blank sheet"}
            </Button>
          </div>
        </li>
        {SAMPLE_OPTIONS.map((sample) => {
          const Icon = ICONS[sample.icon];
          const loading = state.kind === "sample" && state.sampleId === sample.id;
          return (
            <li key={sample.id} className="flex items-start gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">{sample.name}</p>
                  <p className="text-sm text-muted-foreground">{sample.description}</p>
                </div>
                <Button
                  variant="outline"
                  disabled={disabled}
                  onClick={() => onPick(sample.id)}
                  aria-label={`Try the ${sample.name} sample`}
                  className="h-11 self-start sm:h-9"
                >
                  {loading ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                  {loading ? "Creating…" : "Try this sample"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A single "Try a sample" button for small spots such as the overview empty state. */
export function TrySampleButton({ returnTo = "/dashboard", atDatasetLimit = false }: { returnTo?: string; atDatasetLimit?: boolean }) {
  const { state, startSample, upgradeElement, error } = useDatasetCreation({ returnTo, atDatasetLimit });
  const first = SAMPLE_OPTIONS[0];
  const loading = state.kind === "sample";
  return (
    <>
      <Button variant="outline" size="lg" disabled={loading} onClick={() => void startSample(first.id)} className="h-11 sm:h-9">
        {loading ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
        {loading ? "Creating…" : "Try a sample"}
      </Button>
      {error ? (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      ) : null}
      {upgradeElement}
    </>
  );
}
