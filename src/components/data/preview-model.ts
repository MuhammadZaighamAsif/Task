import type { ActionPreview, CellValue, Column, RowChange } from "@/lib/data/types";
import { pluralize } from "./format";

export type ChangeKindLabel = "update" | "insert" | "delete";

export function changeKind(change: RowChange): ChangeKindLabel {
  if (change.before === null) return "insert";
  if (change.after === null) return "delete";
  return "update";
}

function same(a: CellValue | undefined, b: CellValue | undefined): boolean {
  return (a ?? null) === (b ?? null);
}

/** Keys whose value differs between before and after (updates only). */
export function changedKeys(change: RowChange): string[] {
  if (!change.before || !change.after) return [];
  const keys = new Set([...Object.keys(change.before), ...Object.keys(change.after)]);
  return [...keys].filter((key) => !same(change.before?.[key], change.after?.[key]));
}

/**
 * The columns worth showing in a preview table: for updates, only those that
 * change; for inserts and deletes, those that have a value. Capped so the table
 * stays readable, in the dataset's own column order.
 */
export function previewColumns(preview: ActionPreview, columns: readonly Column[], max = 6): Column[] {
  const interesting = new Set<string>();
  for (const change of preview.changes) {
    const kind = changeKind(change);
    if (kind === "update") {
      for (const key of changedKeys(change)) interesting.add(key);
    } else {
      const data = kind === "insert" ? change.after : change.before;
      for (const [key, value] of Object.entries(data ?? {})) {
        if (value !== null && value !== "") interesting.add(key);
      }
    }
  }
  const shown = columns.filter((c) => interesting.has(c.key));
  const chosen = shown.length > 0 ? shown : [...columns];
  return chosen.slice(0, max);
}

/** Text for the confirm button: says what will happen, with a count. */
export function confirmLabel(preview: ActionPreview): string {
  const n = preview.affected;
  switch (preview.plan.kind) {
    case "delete":
      return `Delete ${pluralize(n, "row")}`;
    case "insert":
      return `Add ${pluralize(n, "row")}`;
    default:
      return `Change ${pluralize(n, "row")}`;
  }
}

/** "3 rows will change", "1 row will be deleted"… */
export function impactSentence(preview: ActionPreview): string {
  const n = preview.affected;
  if (n === 0) return "Nothing needs to change.";
  const rows = pluralize(n, "row");
  switch (preview.plan.kind) {
    case "delete":
      return `${rows} will be deleted`;
    case "insert":
      return `${rows} will be added`;
    default:
      return `${rows} will change`;
  }
}
