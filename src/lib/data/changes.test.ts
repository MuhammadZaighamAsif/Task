import { describe, expect, it } from "vitest";
import { invertChanges, parseStoredChanges, planChanges, recoerceRows, swapChanges } from "./changes";
import type { ActionPlan, Column, DataRow } from "./types";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "status", label: "Status", type: "text" },
  { key: "amount", label: "Amount", type: "number" },
];

const rows: DataRow[] = [
  { id: "r1", position: 0, updatedAt: "", data: { name: "A", status: "Unpaid", amount: 10 } },
  { id: "r2", position: 1, updatedAt: "", data: { name: "B", status: "Paid", amount: 20 } },
  { id: "r3", position: 5, updatedAt: "", data: { name: "C", status: "Unpaid", amount: 30 } },
];

let n = 0;
const opts = { nextPosition: 6, newId: () => `new${++n}` };

describe("planChanges", () => {
  it("records before and after for updates and skips rows that already match", () => {
    const plan: ActionPlan = { kind: "update", where: { filters: [{ column: "amount", op: "gte", value: 10 }], match: "all" }, set: { status: "Paid" } };
    const changes = planChanges(plan, rows, columns, opts);
    expect(changes.map((c) => c.rowId)).toEqual(["r1", "r3"]);
    expect(changes[0]).toEqual({ rowId: "r1", before: rows[0].data, after: { name: "A", status: "Paid", amount: 10 }, position: 0 });
  });

  it("records the deleted rows in full, with positions", () => {
    const plan: ActionPlan = { kind: "delete", where: { filters: [{ column: "status", op: "eq", value: "unpaid" }], match: "all" } };
    const changes = planChanges(plan, rows, columns, opts);
    expect(changes.map((c) => [c.rowId, c.position, c.after])).toEqual([["r1", 0, null], ["r3", 5, null]]);
  });

  it("assigns ids and sequential positions to inserts", () => {
    n = 0;
    const plan: ActionPlan = { kind: "insert", rows: [{ name: "X", status: null, amount: 1 }, { name: "Y", status: null, amount: 2 }] };
    const changes = planChanges(plan, rows, columns, opts);
    expect(changes.map((c) => [c.rowId, c.position, c.before])).toEqual([["new1", 6, null], ["new2", 7, null]]);
  });

  it("previews inserts without ids", () => {
    const changes = planChanges({ kind: "insert", rows: [{ name: "X" }] }, rows, columns, { nextPosition: 0, newId: () => null });
    expect(changes[0].rowId).toBeNull();
  });

  it("targets exact rows by id", () => {
    const plan: ActionPlan = { kind: "delete", where: { filters: [{ column: "__id", op: "in", value: ["r2"] }], match: "all" } };
    expect(planChanges(plan, rows, columns, opts).map((c) => c.rowId)).toEqual(["r2"]);
  });
});

describe("undo inversion", () => {
  it("undo of insert deletes the inserted ids", () => {
    const ops = invertChanges("insert", [{ rowId: "a", before: null, after: { name: "X" } }, { rowId: "b", before: null, after: { name: "Y" } }]);
    expect(ops).toEqual({ deleteIds: ["a", "b"], insert: [], restore: [] });
  });

  it("undo of delete re-inserts with the same ids, positions and data", () => {
    const ops = invertChanges("delete", [{ rowId: "r1", before: { name: "A" }, after: null, position: 4 }]);
    expect(ops.insert).toEqual([{ id: "r1", position: 4, data: { name: "A" } }]);
  });

  it("undo of update restores before values", () => {
    const ops = invertChanges("update", [{ rowId: "r1", before: { name: "A", status: "Unpaid" }, after: { name: "A", status: "Paid" } }]);
    expect(ops.restore).toEqual([{ id: "r1", data: { name: "A", status: "Unpaid" } }]);
  });

  it("round-trips: applying then inverting yields the original rows", () => {
    const plan: ActionPlan = { kind: "update", where: { filters: [], match: "all" }, set: { status: "Overdue" } };
    const changes = planChanges(plan, rows, columns, opts);
    const restored = new Map(rows.map((r) => [r.id, r.data]));
    for (const c of changes) restored.set(c.rowId as string, c.after!);
    for (const op of invertChanges("update", changes).restore) restored.set(op.id, op.data);
    expect([...restored.values()]).toEqual(rows.map((r) => r.data));
  });

  it("swaps before/after for the undo record", () => {
    expect(swapChanges([{ rowId: "a", before: { x: 1 }, after: { x: 2 }, position: 3 }])).toEqual([{ rowId: "a", before: { x: 2 }, after: { x: 1 }, position: 3 }]);
  });

  it("parses stored json defensively", () => {
    expect(parseStoredChanges(null)).toEqual([]);
    expect(parseStoredChanges([{ rowId: "a", before: null, after: { x: 1 }, position: 2 }, "junk", { rowId: 5 }])).toEqual([
      { rowId: "a", before: null, after: { x: 1 }, position: 2 },
      { rowId: null, before: null, after: null },
    ]);
  });
});

describe("recoerceRows", () => {
  it("re-types values that fit and keeps those that don't", () => {
    const prev: Column[] = [{ key: "v", label: "V", type: "text" }];
    const next: Column[] = [{ key: "v", label: "V", type: "number" }];
    const data: DataRow[] = [
      { id: "1", position: 0, updatedAt: "", data: { v: "1,200" } },
      { id: "2", position: 1, updatedAt: "", data: { v: "n/a" } },
      { id: "3", position: 2, updatedAt: "", data: { v: null } },
    ];
    expect(recoerceRows(data, prev, next)).toEqual([{ id: "1", position: 0, data: { v: 1200 } }]);
    expect(recoerceRows(data, prev, prev)).toEqual([]);
  });
});
