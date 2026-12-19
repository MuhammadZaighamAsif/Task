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
import { SelectField } from "./field";
import { COLUMN_TYPE_LABELS } from "./format";

/** `at` (add only): where the new column goes (0 = first). Without it the column goes at the end. */
export type ColumnDialogState = { column: Column; mode: "rename" | "type" | "add"; at?: number } | null;

/** The placeholder the "add column" dialog starts from (the real key is made when it is saved). */
export const NEW_COLUMN: Column = { key: "", label: "", type: "text" };

export function ColumnDialog({
  state,
  onOpenChange,
  onSave,
}: {
  state: ColumnDialogState;
  onOpenChange: (open: boolean) => void;
  /** Resolve with an error message to keep the dialog open, or null when saved. */
  onSave: (column: Column, next: { label: string; type: ColumnType }) => Promise<string | null>;
}) {
  return (
    <Dialog open={state !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {state ? <ColumnForm key={`${state.column.key || "new"}-${state.mode}`} state={state} onClose={() => onOpenChange(false)} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ColumnForm({
  state,
  onClose,
  onSave,
}: {
  state: NonNullable<ColumnDialogState>;
  onClose: () => void;
  onSave: (column: Column, next: { label: string; type: ColumnType }) => Promise<string | null>;
}) {
  const { column, mode } = state;
  const [label, setLabel] = useState(column.label);
  const [type, setType] = useState<ColumnType>(column.type);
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
    const failure = await onSave(column, { label: trimmed, type });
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
            ? "The new column appears at the end, empty for every row. You can fill it in cell by cell."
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
          <Label htmlFor="column-type">
            {mode === "add" ? (
              "Type"
            ) : (
              <>
                Type for <span className="font-semibold">{column.label}</span>
              </>
            )}
          </Label>
          <SelectField id="column-type" value={type} autoFocus={mode === "type"} onChange={(event) => setType(event.target.value as ColumnType)}>
            {COLUMN_TYPES.map((t) => (
              <option key={t} value={t}>
                {COLUMN_TYPE_LABELS[t]}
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
