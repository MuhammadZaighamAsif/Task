/**
 * Blank sheets: people name a sheet and choose its columns instead of uploading
 * a file. Pure helpers shared by the dialog (presets, validation) and the API.
 */
import { z } from "zod";
import { buildColumnDefs, slugifyKey } from "./detect";
import { COLUMN_TYPES, type Column, type ColumnType } from "./types";

export const MAX_BLANK_COLUMNS = 30;

export type BlankColumnInput = { label: string; type: ColumnType };

export const blankSheetSchema = z.object({
  name: z.string().trim().min(1, "Give the sheet a name.").max(120),
  columns: z
    .array(z.object({ label: z.string().trim().max(80), type: z.enum(COLUMN_TYPES) }))
    .min(1, "Add at least one column.")
    .max(MAX_BLANK_COLUMNS),
});

/** Turns the chosen labels and types into real columns with unique keys. Empty labels are dropped. */
export function buildBlankColumns(input: readonly BlankColumnInput[]): Column[] {
  const filled = input.filter((c) => c.label.trim() !== "");
  const defs = buildColumnDefs(filled.map((c) => c.label));
  return filled.map((c, i) => ({ key: defs[i].key, label: defs[i].label, type: c.type }));
}

export type BlankPreset = { id: string; name: string; columns: BlankColumnInput[] };

export const BLANK_PRESETS: readonly BlankPreset[] = [
  {
    id: "contacts",
    name: "Contacts",
    columns: [
      { label: "Name", type: "text" },
      { label: "Email", type: "email" },
      { label: "Phone", type: "phone" },
      { label: "Company", type: "text" },
      { label: "Notes", type: "text" },
    ],
  },
  {
    id: "orders",
    name: "Orders",
    columns: [
      { label: "Order ID", type: "text" },
      { label: "Customer", type: "text" },
      { label: "Date", type: "date" },
      { label: "Amount", type: "currency" },
      { label: "Paid", type: "boolean" },
    ],
  },
  {
    id: "expenses",
    name: "Expenses",
    columns: [
      { label: "Date", type: "date" },
      { label: "Description", type: "text" },
      { label: "Category", type: "text" },
      { label: "Amount", type: "currency" },
      { label: "Receipt", type: "boolean" },
    ],
  },
  {
    id: "tasks",
    name: "Tasks",
    columns: [
      { label: "Task", type: "text" },
      { label: "Owner", type: "text" },
      { label: "Due date", type: "date" },
      { label: "Done", type: "boolean" },
    ],
  },
  {
    id: "stock",
    name: "Stock",
    columns: [
      { label: "Item", type: "text" },
      { label: "Quantity", type: "number" },
      { label: "Unit price", type: "currency" },
      { label: "Supplier", type: "text" },
    ],
  },
];

/** The columns a new blank sheet starts with. */
export const DEFAULT_BLANK_COLUMNS: BlankColumnInput[] = [
  { label: "Name", type: "text" },
  { label: "Notes", type: "text" },
];

/** A key for a column added later: snake_case from the label, never one that is already taken. */
export function uniqueColumnKey(label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = slugifyKey(label) || `column_${used.size + 1}`;
  let key = base;
  for (let n = 2; used.has(key); n += 1) {
    const suffix = `_${n}`;
    key = `${base.slice(0, 40 - suffix.length)}${suffix}`;
  }
  return key;
}
