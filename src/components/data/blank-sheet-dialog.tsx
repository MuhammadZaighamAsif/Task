"use client";

import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BLANK_PRESETS, DEFAULT_BLANK_COLUMNS, MAX_BLANK_COLUMNS, type BlankColumnInput } from "@/lib/data/blank";
import { COLUMN_TYPES, type ColumnType } from "@/lib/data/types";
import { SelectField } from "./field";
import { COLUMN_TYPE_LABELS } from "./format";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Resolves with an error message to show, or null when the sheet was created. */
  onCreate: (input: { name: string; columns: BlankColumnInput[] }) => Promise<string | null>;
  /** Wording for other uses of the same form (adding a tab). */
  words?: Partial<typeof DEFAULT_WORDS>;
};

const DEFAULT_WORDS = {
  title: "New blank sheet",
  description: "Name your sheet and choose its columns. You can add rows by hand or ask the assistant to add them. Columns can be renamed later.",
  nameLabel: "Sheet name",
  namePlaceholder: "For example: Pet shop customers",
  nameError: "Give the sheet a name.",
  submit: "Create sheet",
  busy: "Creating…",
};

/** Start a sheet from scratch: give it a name and choose its columns (or begin from a preset). */
export function BlankSheetDialog({ open, onOpenChange, onCreate, words }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">{open ? <BlankForm onClose={() => onOpenChange(false)} onCreate={onCreate} words={{ ...DEFAULT_WORDS, ...words }} /> : null}</DialogContent>
    </Dialog>
  );
}

type Draft = BlankColumnInput & { id: number };

function BlankForm({ onClose, onCreate, words }: { onClose: () => void; onCreate: Props["onCreate"]; words: typeof DEFAULT_WORDS }) {
  const [name, setName] = useState("");
  const [nextId, setNextId] = useState(DEFAULT_BLANK_COLUMNS.length);
  const [columns, setColumns] = useState<Draft[]>(() => DEFAULT_BLANK_COLUMNS.map((c, id) => ({ ...c, id })));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function applyPreset(id: string) {
    const preset = BLANK_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setColumns(preset.columns.map((c, i) => ({ ...c, id: nextId + i })));
    setNextId(nextId + preset.columns.length);
    if (!name.trim()) setName(preset.name);
  }

  function update(id: number, patch: Partial<BlankColumnInput>) {
    setColumns((current) => current.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const filled = columns.filter((c) => c.label.trim() !== "");
    if (!name.trim()) {
      setError(words.nameError);
      return;
    }
    if (filled.length === 0) {
      setError("Add at least one column with a name.");
      return;
    }
    setBusy(true);
    setError(null);
    const problem = await onCreate({ name: name.trim(), columns: filled.map(({ label, type }) => ({ label: label.trim(), type })) });
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    onClose();
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="grid gap-4">
      <DialogHeader className="pr-8">
        <DialogTitle>{words.title}</DialogTitle>
        <DialogDescription>{words.description}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-1.5">
        <Label htmlFor="blank-name">{words.nameLabel}</Label>
        <Input
          id="blank-name"
          autoFocus
          autoComplete="off"
          maxLength={120}
          placeholder={words.namePlaceholder}
          value={name}
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
          className="h-11 sm:h-9"
        />
      </div>

      <div className="grid gap-1.5">
        <span className="text-sm font-medium text-foreground">Start from</span>
        <div className="flex flex-wrap gap-2">
          {BLANK_PRESETS.map((preset) => (
            <Button key={preset.id} type="button" variant="outline" size="sm" disabled={busy} onClick={() => applyPreset(preset.id)} className="h-9">
              {preset.name}
            </Button>
          ))}
        </div>
      </div>

      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="mb-1 text-sm font-medium text-foreground">Columns</legend>
        <ul className="grid max-h-64 gap-2 overflow-y-auto pr-1">
          {columns.map((column, index) => (
            <li key={column.id} className="flex items-center gap-2">
              <Input
                aria-label={`Column ${index + 1} name`}
                autoComplete="off"
                maxLength={80}
                placeholder={`Column ${index + 1}`}
                value={column.label}
                onChange={(event) => update(column.id, { label: event.target.value })}
                className="h-11 min-w-0 flex-1 sm:h-9"
              />
              <SelectField
                aria-label={`Column ${index + 1} type`}
                value={column.type}
                onChange={(event) => update(column.id, { type: event.target.value as ColumnType })}
                className="w-32 shrink-0"
              >
                {COLUMN_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {COLUMN_TYPE_LABELS[type]}
                  </option>
                ))}
              </SelectField>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove column ${index + 1}`}
                disabled={columns.length === 1}
                onClick={() => setColumns((current) => current.filter((c) => c.id !== column.id))}
                className="size-9 shrink-0 text-muted-foreground"
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={columns.length >= MAX_BLANK_COLUMNS}
          onClick={() => {
            setColumns((current) => [...current, { id: nextId, label: "", type: "text" }]);
            setNextId(nextId + 1);
          }}
          className="h-9 justify-self-start gap-1.5"
        >
          <Plus aria-hidden="true" />
          Add column
        </Button>
      </fieldset>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={busy} className="h-11 sm:h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={busy} className="h-11 sm:h-9">
          {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
          {busy ? words.busy : words.submit}
        </Button>
      </DialogFooter>
    </form>
  );
}
