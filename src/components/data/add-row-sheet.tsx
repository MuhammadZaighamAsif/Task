"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Column, RowData } from "@/lib/data/types";
import { TypedInput } from "./field";
import { COLUMN_TYPE_LABELS } from "./format";
import { buildRowData } from "./row-data";

export function AddRowSheet({
  open,
  onOpenChange,
  columns,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columns: Column[];
  /** Resolves with an error message to show, or null when the row was added. */
  onSubmit: (data: RowData) => Promise<string | null>;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <AddRowForm columns={columns} onSubmit={onSubmit} onClose={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function AddRowForm({
  columns,
  onSubmit,
  onClose,
}: {
  columns: Column[];
  onSubmit: (data: RowData) => Promise<string | null>;
  onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const built = buildRowData(columns, values);
    if (!built.ok) {
      setErrors(built.errors);
      setFormError(built.empty ? "Fill in at least one field to add a row." : null);
      return;
    }
    setErrors({});
    setFormError(null);
    setSaving(true);
    const failure = await onSubmit(built.data);
    if (failure) {
      setFormError(failure);
      setSaving(false);
    } else {
      onClose();
    }
  }

  return (
    <form method="post" onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <SheetHeader className="border-b border-border pr-12">
        <SheetTitle>Add a row</SheetTitle>
        <SheetDescription>Fill in what you know. Empty fields stay empty.</SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {columns.map((column, index) => {
          const id = `add-row-${column.key}`;
          const error = errors[column.key];
          return (
            <div key={column.key} className="grid gap-1.5">
              <Label htmlFor={id}>
                {column.label}
                <span className="text-xs font-normal text-muted-foreground">{COLUMN_TYPE_LABELS[column.type]}</span>
              </Label>
              <TypedInput
                id={id}
                column={column}
                value={values[column.key] ?? ""}
                autoFocus={index === 0}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                onChange={(value) => {
                  setValues((current) => ({ ...current, [column.key]: value }));
                  if (error) setErrors((current) => ({ ...current, [column.key]: "" }));
                }}
              />
              {error ? (
                <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
        {formError ? (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        ) : null}
      </div>
      <SheetFooter className="border-t border-border sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="h-11 sm:h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={saving} className="h-11 sm:h-9">
          {saving ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
          Add row
        </Button>
      </SheetFooter>
    </form>
  );
}
