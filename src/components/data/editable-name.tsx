"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NAME_MAX } from "./dataset-dialogs";

/** Heading that turns into an input on click. Enter or leaving the field saves, Escape cancels. */
export function EditableName({ name, onSave }: { name: string; onSave: (name: string) => Promise<string | null> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);

  async function commit() {
    const trimmed = value.trim();
    if (!trimmed || trimmed === name) {
      setEditing(false);
      setError(null);
      return;
    }
    const failure = await onSave(trimmed);
    if (failure) setError(failure);
    else {
      setEditing(false);
      setError(null);
    }
  }

  if (!editing) {
    return (
      <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-foreground">
        <button
          type="button"
          onClick={() => {
            setValue(name);
            setEditing(true);
          }}
          className="group flex min-h-11 max-w-full items-center gap-2 rounded-md text-left outline-none sm:min-h-0 focus-visible:ring-2 focus-visible:ring-ring/60"
          aria-label={`${name}. Rename spreadsheet`}
          title="Click to rename"
        >
          <span className="truncate">{name}</span>
          <Pencil aria-hidden="true" className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-sm:opacity-100" />
        </button>
      </h1>
    );
  }

  return (
    <div className="min-w-0">
      <h1 className="sr-only">{name}</h1>
      <Input
        autoFocus
        value={value}
        maxLength={NAME_MAX}
        aria-label="Spreadsheet name"
        aria-invalid={error ? true : undefined}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void commit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            setEditing(false);
            setError(null);
          }
        }}
        className="h-11 text-xl font-semibold sm:h-10 md:text-xl"
      />
      {error ? (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
