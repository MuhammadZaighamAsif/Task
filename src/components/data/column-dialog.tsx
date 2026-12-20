"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COLUMN_TYPES, type Column, type ColumnType } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { COLUMN_TYPE_ICONS } from "./column-icons";
import { SelectField } from "./field";
import { COLUMN_TYPE_LABELS } from "./format";

/** `at` (add only): where the new column goes (0 = first). Without it the column goes at the end. */
export type ColumnDialogState = { column: Column; mode: "rename" | "type" | "add"; at?: number } | null;

/** One line on what each type is for, shown under its name in the picker. */
const TYPE_HINTS: Record<ColumnType, string> = {
  text: "Names, notes, anything",
  number: "Counts and quantities",
  currency: "Prices and amounts",
  date: "Calendar dates",
  boolean: "Yes or no",
  email: "Email addresses",
  phone: "Phone numbers",
  url: "Web links",
};

/** The column types as a grid of choices, so a person sees what each one is for. */
function TypePicker({ value, onChange, autoFocus }: { value: ColumnType; onChange: (type: ColumnType) => void; autoFocus?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Column type" className="grid grid-cols-2 gap-2">
      {COLUMN_TYPES.map((t, index) => {
        const Icon = COLUMN_TYPE_ICONS[t];
        const selected = t === value;
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={selected}
            // One tab stop for the group; arrow keys move within it.
            tabIndex={selected ? 0 : -1}
            autoFocus={autoFocus && selected}
            onClick={() => onChange(t)}
            onKeyDown={(event) => {
              const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const next = COLUMN_TYPES[(index + step + COLUMN_TYPES.length) % COLUMN_TYPES.length];
              onChange(next);
              (event.currentTarget.parentElement?.children[COLUMN_TYPES.indexOf(next)] as HTMLElement | undefined)?.focus();
            }}
            className={cn(
              "flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
              selected ? "border-primary bg-primary/5" : "border-input hover:bg-muted",
            )}
          >
            <Icon aria-hidden="true" className={cn("size-4 shrink-0", selected ? "text-primary" : "text-muted-foreground")} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{COLUMN_TYPE_LABELS[t]}</span>
              <span className="block truncate text-xs text-muted-foreground">{TYPE_HINTS[t]}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The placeholder the "add column" dialog starts from (the real key is made when it is saved). */
export const NEW_COLUMN: Column = { key: "", label: "", type: "text" };

export type ColumnSave = { label: string; type: ColumnType; /** Add only: where the column goes (0 = first). */ at?: number };

export function ColumnDialog({
  state,
  onOpenChange,
  onSave,
  columns = [],
}: {
  state: ColumnDialogState;
  onOpenChange: (open: boolean) => void;
  /** Resolve with an error message to keep the dialog open, or null when saved. */
  onSave: (column: Column, next: ColumnSave) => Promise<string | null>;
  /** The sheet's columns, so a new one can be placed after any of them. */
  columns?: readonly Column[];
}) {
  return (
    <Dialog open={state !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {state ? <ColumnForm key={`${state.column.key || "new"}-${state.mode}`} state={state} columns={columns} onClose={() => onOpenChange(false)} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ColumnForm({
  state,
  columns,
  onClose,
  onSave,
}: {
  state: NonNullable<ColumnDialogState>;
  columns: readonly Column[];
  onClose: () => void;
  onSave: (column: Column, next: ColumnSave) => Promise<string | null>;
}) {
  const { column, mode } = state;
  const [label, setLabel] = useState(column.label);
  const [type, setType] = useState<ColumnType>(column.type);
  // Where a new column goes: an index into the sheet's columns. Starts at the clicked spot, else the end.
  const [position, setPosition] = useState(String(Math.min(state.at ?? columns.length, columns.length)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) {
      setError("Give the column a name.");
      return;
    }
    if (trimmed === column.label && type === column.type) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    const failure = await onSave(column, { label: trimmed, type, ...(mode === "add" ? { at: Number(position) } : {}) });
    if (failure) {
      setError(failure);
      setSaving(false);
    } else {
      onClose();
    }
  }

  return (
    <form method="post" onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{mode === "add" ? "Add a column" : mode === "rename" ? "Rename column" : "Change column type"}</DialogTitle>
        <DialogDescription>
          {mode === "add"
            ? "The new column is empty for every row. Fill it in cell by cell, or ask the assistant to fill it."
            : mode === "rename"
              ? "This only changes the name shown here and in exports. Your data stays as it is."
              : "The type decides how values are shown, sorted and filtered. Check a few rows afterwards."}
        </DialogDescription>
      </DialogHeader>
      {mode === "rename" || mode === "add" ? (
        <div className="grid gap-1.5">
          <Label htmlFor="column-label">Column name</Label>
          <Input
            id="column-label"
            value={label}
            maxLength={80}
            autoFocus
            autoComplete="off"
            placeholder={mode === "add" ? "For example: Notes" : undefined}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setLabel(event.target.value)}
            className="h-11 sm:h-9"
            aria-invalid={error ? true : undefined}
          />
        </div>
      ) : null}
      {mode === "type" || mode === "add" ? (
        <div className="grid gap-1.5">
          <Label id="column-type-label">
            {mode === "add" ? (
              "Type"
            ) : (
              <>
                Type for <span className="font-semibold">{column.label}</span>
              </>
            )}
          </Label>
          <TypePicker value={type} onChange={setType} autoFocus={mode === "type"} />
        </div>
      ) : null}
      {mode === "add" && columns.length > 0 ? (
        <div className="grid gap-1.5">
          <Label htmlFor="column-position">Position</Label>
          <SelectField id="column-position" value={position} onChange={(event) => setPosition(event.target.value)}>
            <option value={columns.length}>At the end</option>
            <option value={0}>At the start</option>
            {columns.slice(0, -1).map((c, i) => (
              <option key={c.key} value={i + 1}>
                After {c.label}
              </option>
            ))}
          </SelectField>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="h-11 sm:h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={saving} className="h-11 sm:h-9">
          {saving ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
          {mode === "add" ? "Add column" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
