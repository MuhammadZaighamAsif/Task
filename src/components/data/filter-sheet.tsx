"use client";

import { useState } from "react";
import { Plus, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { Column, Where } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { SelectField, TypedInput } from "./field";
import {
  defaultOp,
  describeChip,
  isChipValid,
  newChipId,
  operatorsFor,
  opLabel,
  opNeedsValue,
  type FilterChip,
} from "./filters";

type Props = {
  columns: Column[];
  chips: FilterChip[];
  match: Where["match"];
  onAdd: (chip: FilterChip) => void;
  onRemove: (id: string) => void;
  onMatch: (match: Where["match"]) => void;
  onClear: () => void;
};

/** "Filters" button that opens the filter builder (a side sheet, a bottom-friendly full-width sheet on phones). */
export function FilterSheet({ columns, chips, match, onAdd, onRemove, onMatch, onClear }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant="outline" className="h-11 gap-2 sm:h-9" aria-label={chips.length ? `Filters, ${chips.length} active` : "Filters"} />}
      >
        <SlidersHorizontal aria-hidden="true" />
        Filters
        {chips.length > 0 ? <Badge className="ml-0.5">{chips.length}</Badge> : null}
      </SheetTrigger>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle>Filter rows</SheetTitle>
          <SheetDescription>Show only the rows that match. Your data is never changed by filtering.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">
          <FilterBuilder columns={columns} onAdd={onAdd} />
          <div className="mt-6 space-y-3">
            <h3 className="text-sm font-medium text-foreground">Active filters</h3>
            {chips.length === 0 ? (
              <p className="text-sm text-muted-foreground">No filters yet.</p>
            ) : (
              <>
                {chips.length > 1 ? (
                  <fieldset className="space-y-1.5">
                    <legend className="text-xs text-muted-foreground">Show rows that match</legend>
                    <div className="inline-flex rounded-lg border border-border p-0.5" role="radiogroup" aria-label="How filters combine">
                      {(["all", "any"] as const).map((value) => (
                        <label
                          key={value}
                          className={cn(
                            "flex min-h-10 cursor-pointer items-center rounded-md px-3 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring sm:min-h-8",
                            match === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <input
                            type="radio"
                            name="filter-match"
                            value={value}
                            checked={match === value}
                            onChange={() => onMatch(value)}
                            className="sr-only"
                          />
                          {value === "all" ? "All filters" : "Any filter"}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : null}
                <ul className="flex flex-col gap-2">
                  {chips.map((chip) => (
                    <li key={chip.id}>
                      <ChipPill chip={chip} columns={columns} onRemove={onRemove} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
        <SheetFooter className="border-t border-border sm:flex-row sm:justify-between">
          <Button
            variant="ghost"
            disabled={chips.length === 0}
            onClick={onClear}
            className="h-11 sm:h-9"
          >
            Clear all
          </Button>
          <Button onClick={() => setOpen(false)} className="h-11 sm:h-9">
            Done
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function FilterBuilder({ columns, onAdd }: { columns: Column[]; onAdd: (chip: FilterChip) => void }) {
  const [columnKey, setColumnKey] = useState(columns[0]?.key ?? "");
  const column = columns.find((c) => c.key === columnKey) ?? columns[0];
  const [op, setOp] = useState(() => (column ? defaultOp(column.type) : "contains"));
  const [value, setValue] = useState("");

  if (!column) return null;
  const ops = operatorsFor(column.type);
  const draft: FilterChip = { id: "draft", column: column.key, op, value };
  const valid = isChipValid(draft, columns);

  function add() {
    if (!valid) return;
    onAdd({ ...draft, id: newChipId(), value: value.trim() });
    setValue("");
  }

  return (
    <form
      method="post"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
    >
      <h3 className="text-sm font-medium text-foreground">Add a filter</h3>
      <div className="grid gap-1.5">
        <Label htmlFor="filter-column">Column</Label>
        <SelectField
          id="filter-column"
          value={column.key}
          onChange={(event) => {
            const next = columns.find((c) => c.key === event.target.value);
            if (!next) return;
            setColumnKey(next.key);
            setOp(defaultOp(next.type));
            setValue("");
          }}
        >
          {columns.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="filter-op">Condition</Label>
        <SelectField id="filter-op" value={op} onChange={(event) => setOp(event.target.value as FilterChip["op"])}>
          {ops.map((o) => (
            <option key={o} value={o}>
              {opLabel(o, column.type)}
            </option>
          ))}
        </SelectField>
      </div>
      {opNeedsValue(op) ? (
        <div className="grid gap-1.5">
          <Label htmlFor="filter-value">Value</Label>
          <TypedInput
            key={column.key}
            id="filter-value"
            column={op === "contains" || op === "not_contains" ? { ...column, type: "text" } : column}
            value={value}
            onChange={setValue}
          />
        </div>
      ) : null}
      <Button type="submit" variant="outline" disabled={!valid} className="h-11 w-full gap-1.5 sm:h-9">
        <Plus aria-hidden="true" />
        Add filter
      </Button>
    </form>
  );
}

function ChipPill({ chip, columns, onRemove }: { chip: FilterChip; columns: Column[]; onRemove: (id: string) => void }) {
  const text = describeChip(chip, columns);
  return (
    <span className="flex items-center justify-between gap-2 rounded-lg bg-muted py-1 pr-1 pl-3 text-sm text-foreground">
      <span className="min-w-0 truncate" title={text}>
        {text}
      </span>
      <Button variant="ghost" size="icon-sm" aria-label={`Remove filter: ${text}`} onClick={() => onRemove(chip.id)} className="size-9 shrink-0 sm:size-7">
        <X aria-hidden="true" />
      </Button>
    </span>
  );
}

/** Removable chips shown above the table so active filters are always visible. */
export function FilterChips({
  columns,
  chips,
  match,
  onRemove,
  onClear,
}: {
  columns: Column[];
  chips: FilterChip[];
  match: Where["match"];
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
      {chips.map((chip, index) => (
        <li key={chip.id} className="flex items-center gap-2">
          {index > 0 ? <span className="text-xs text-muted-foreground">{match === "all" ? "and" : "or"}</span> : null}
          <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 py-0.5 pr-0.5 pl-3 text-xs font-medium text-foreground">
            <span className="truncate">{describeChip(chip, columns)}</span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Remove filter: ${describeChip(chip, columns)}`}
              onClick={() => onRemove(chip.id)}
              className="size-6 shrink-0 rounded-full"
            >
              <X aria-hidden="true" />
            </Button>
          </span>
        </li>
      ))}
      <li>
        <Button variant="ghost" size="sm" onClick={onClear} className="h-7 text-xs text-muted-foreground">
          Clear filters
        </Button>
      </li>
    </ul>
  );
}
