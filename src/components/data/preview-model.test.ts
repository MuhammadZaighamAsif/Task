import { describe, expect, it } from "vitest";
import type { ActionPreview, Column } from "@/lib/data/types";
import { changedKeys, changeKind, confirmLabel, impactSentence, previewColumns } from "./preview-model";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "status", label: "Status", type: "text" },
  { key: "amount", label: "Amount", type: "currency" },
];

const update: ActionPreview = {
  plan: { kind: "update", where: { filters: [], match: "all" }, set: { status: "Paid" } },
  summary: "Mark 2 customers as Paid",
  affected: 2,
  truncated: false,
  changes: [
    { rowId: "1", before: { name: "A", status: "Unpaid", amount: 5 }, after: { name: "A", status: "Paid", amount: 5 } },
    { rowId: "2", before: { name: "B", status: "Overdue", amount: 9 }, after: { name: "B", status: "Paid", amount: 9 } },
  ],
};

describe("preview model", () => {
  it("classifies changes", () => {
    expect(changeKind(update.changes[0])).toBe("update");
    expect(changeKind({ rowId: null, before: null, after: { name: "x" } })).toBe("insert");
    expect(changeKind({ rowId: "1", before: { name: "x" }, after: null })).toBe("delete");
  });
  it("finds the changed keys", () => {
    expect(changedKeys(update.changes[0])).toEqual(["status"]);
  });
  it("shows only changed columns for updates", () => {
    expect(previewColumns(update, columns).map((c) => c.key)).toEqual(["status"]);
  });
  it("shows filled columns for inserts and caps the count", () => {
    const insert: ActionPreview = {
      plan: { kind: "insert", rows: [] },
      summary: "Add a row",
      affected: 1,
      truncated: false,
      changes: [{ rowId: null, before: null, after: { name: "Z", amount: 3, status: null } }],
    };
    expect(previewColumns(insert, columns).map((c) => c.key)).toEqual(["name", "amount"]);
    expect(previewColumns(insert, columns, 1)).toHaveLength(1);
  });
  it("words the confirm button and impact", () => {
    expect(confirmLabel(update)).toBe("Change 2 rows");
    expect(impactSentence(update)).toBe("2 rows will change");
    const del: ActionPreview = { ...update, plan: { kind: "delete", where: { filters: [], match: "all" } }, affected: 1 };
    expect(confirmLabel(del)).toBe("Delete 1 row");
    expect(impactSentence(del)).toBe("1 row will be deleted");
    expect(impactSentence({ ...update, affected: 0 })).toBe("Nothing needs to change.");
  });
});
