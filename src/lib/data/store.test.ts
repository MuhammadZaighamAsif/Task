import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AlreadyUndoneError, NotUndoableError, NothingToChangeError, PlanError, RowLimitError, StalePreviewError } from "./errors";
import { ROW_ID_COLUMN } from "./engine";
import { addTab, applyAction, applyActionDetailed, buildPreview, createDatasetFromRows, deleteDataset, getDataset, getDatasetBySlug, listWorkbookTabs, loadAllRows, loadFirstRows, renameTab, undoChange, updateDataset, type Db } from "./store";
import type { Column, RowData } from "./types";

type Rec = Record<string, unknown>;
type Filter = { kind: "eq" | "in" | "is"; col: string; val: unknown };

/** A tiny in-memory stand-in for the parts of the Supabase client the store uses. */
function fakeDb(plan: "free" | "pro" = "free", failOn?: (table: string, op: string, call: number) => boolean) {
  const tables: Record<string, Rec[]> = { datasets: [], dataset_rows: [], dataset_changes: [], profiles: [{ id: "owner", plan }] };
  const calls: Record<string, number> = {};

  class Q {
    private filters: Filter[] = [];
    private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
    private payload: Rec | Rec[] | null = null;
    private onConflict = "id";
    private returning = false;
    private cols = "*";
    private orders: { col: string; asc: boolean }[] = [];
    private from_ = 0;
    private to_ = Infinity;
    private lim = Infinity;
    private head = false;
    private wantCount = false;
    private mode: "many" | "maybe" | "single" = "many";
    constructor(private table: string) {}
    select(cols = "*", opts?: { count?: string; head?: boolean }) {
      if (this.op === "select") this.cols = cols;
      else this.returning = true;
      if (opts?.count) this.wantCount = true;
      if (opts?.head) this.head = true;
      return this;
    }
    insert(p: Rec | Rec[]) { this.op = "insert"; this.payload = p; return this; }
    upsert(p: Rec | Rec[], o?: { onConflict?: string }) { this.op = "upsert"; this.payload = p; this.onConflict = o?.onConflict ?? "id"; return this; }
    update(p: Rec) { this.op = "update"; this.payload = p; return this; }
    delete() { this.op = "delete"; return this; }
    eq(col: string, val: unknown) { this.filters.push({ kind: "eq", col, val }); return this; }
    in(col: string, val: unknown[]) { this.filters.push({ kind: "in", col, val }); return this; }
    is(col: string, val: unknown) { this.filters.push({ kind: "is", col, val }); return this; }
    order(col: string, o?: { ascending?: boolean }) { this.orders.push({ col, asc: o?.ascending !== false }); return this; }
    range(a: number, b: number) { this.from_ = a; this.to_ = b; return this; }
    limit(n: number) { this.lim = n; return this; }
    maybeSingle() { this.mode = "maybe"; return this; }
    single() { this.mode = "single"; return this; }
    private match(r: Rec) {
      return this.filters.every((f) => (f.kind === "in" ? (f.val as unknown[]).includes(r[f.col]) : f.kind === "is" ? (r[f.col] ?? null) === f.val : r[f.col] === f.val));
    }
    private run(): { data: unknown; error: { message: string } | null; count?: number } {
      const key = `${this.table}:${this.op}`;
      calls[key] = (calls[key] ?? 0) + 1;
      if (failOn?.(this.table, this.op, calls[key])) return { data: null, error: { message: "boom" } };
      const rows = tables[this.table];
      const now = new Date().toISOString();
      const pick = (r: Rec) => (this.cols === "*" ? r : Object.fromEntries(this.cols.split(",").map((c) => c.trim()).map((c) => [c, r[c]])));
      let out: Rec[] = [];
      if (this.op === "insert") {
        for (const p of [this.payload].flat() as Rec[]) {
          const rec: Rec = { id: randomUUID(), created_at: now, updated_at: now, undone_at: null, row_count: 0, ...p };
          rows.push(rec);
          out.push(rec);
        }
      } else if (this.op === "upsert") {
        for (const p of [this.payload].flat() as Rec[]) {
          const existing = rows.find((r) => r[this.onConflict] === p[this.onConflict]);
          if (existing) Object.assign(existing, p, { updated_at: now });
          else rows.push({ created_at: now, updated_at: now, ...p });
          out.push(existing ?? p);
        }
      } else if (this.op === "update") {
        out = rows.filter((r) => this.match(r));
        out.forEach((r) => Object.assign(r, this.payload, { updated_at: now }));
      } else if (this.op === "delete") {
        out = rows.filter((r) => this.match(r));
        tables[this.table] = rows.filter((r) => !out.includes(r));
        if (this.table === "datasets") {
          for (const t of ["dataset_rows", "dataset_changes"]) tables[t] = tables[t].filter((r) => !out.some((d) => d.id === r.dataset_id));
        }
      } else {
        out = rows.filter((r) => this.match(r));
        for (const o of [...this.orders].reverse()) out.sort((a, b) => ((a[o.col] as number) > (b[o.col] as number) ? 1 : (a[o.col] as number) < (b[o.col] as number) ? -1 : 0) * (o.asc ? 1 : -1));
        if (this.head) return { data: null, error: null, count: out.length };
        out = out.slice(this.from_, Math.min(this.to_ + 1, this.from_ + this.lim));
      }
      const shaped = (this.op === "select" || this.returning ? out.map(pick) : null) as Rec[] | null;
      if (this.mode !== "many") {
        if (!shaped || shaped.length === 0) return this.mode === "single" ? { data: null, error: { message: "no rows" } } : { data: null, error: null };
        return { data: shaped[0], error: null };
      }
      return { data: shaped, error: null, count: this.wantCount ? out.length : undefined };
    }
    then<T>(resolve: (v: ReturnType<Q["run"]>) => T) { return Promise.resolve(this.run()).then(resolve); }
  }

  const db = { from: (t: string) => new Q(t), auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) } } as unknown as Db;
  return { db, tables };
}

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "status", label: "Status", type: "text" },
  { key: "amount", label: "Amount", type: "currency" },
];
const seed: RowData[] = [
  { name: "A", status: "Unpaid", amount: 10 },
  { name: "B", status: "Paid", amount: 20 },
  { name: "C", status: "Unpaid", amount: 30 },
];

async function setup(plan: "free" | "pro" = "free", failOn?: Parameters<typeof fakeDb>[1]) {
  const f = fakeDb(plan, failOn);
  const datasetId = await createDatasetFromRows(f.db, { ownerId: "owner", name: "T", sourceFilename: "t.csv", columns, rows: seed, summary: "Imported" });
  return { ...f, datasetId };
}
const base = { ownerId: "owner", actor: "user" } as const;
const rowsOf = async (db: Db, id: string) => (await loadAllRows(db, id)).map((r) => r.data);
const unpaid = { filters: [{ column: "status", op: "eq" as const, value: "Unpaid" }], match: "all" as const };

describe("store: import and read", () => {
  it("creates a dataset with ordered rows and an import log", async () => {
    const { db, tables, datasetId } = await setup();
    const ds = await getDataset(db, datasetId);
    expect(ds).toMatchObject({ name: "T", rowCount: 3, sourceFilename: "t.csv" });
    expect((await loadAllRows(db, datasetId)).map((r) => r.position)).toEqual([0, 1, 2]);
    expect(tables.dataset_changes[0]).toMatchObject({ kind: "import", affected: 3 });
    expect(await getDataset(db, "not-a-uuid")).toBeNull();
  });

  it("removes the dataset if inserting rows fails", async () => {
    const f = fakeDb("free", (t, op) => t === "dataset_rows" && op === "insert");
    await expect(createDatasetFromRows(f.db, { ownerId: "owner", name: "T", sourceFilename: null, columns, rows: seed, summary: "x" })).rejects.toThrow();
    expect(f.tables.datasets).toHaveLength(0);
  });
});

describe("store: preview and apply", () => {
  it("previews without writing", async () => {
    const { db, datasetId, tables } = await setup();
    const p = await buildPreview(db, datasetId, { kind: "update", where: unpaid, set: { status: "Overdue" } });
    expect(p.affected).toBe(2);
    expect(p.summary).toBe('Update 2 rows: set Status to "Overdue"');
    expect(p.changes[0]).toMatchObject({ before: { status: "Unpaid" }, after: { status: "Overdue" } });
    expect(tables.dataset_changes).toHaveLength(1);
  });

  it("applies an update, logs real ids and keeps row_count", async () => {
    const { db, datasetId, tables } = await setup();
    const res = await applyAction(db, { ...base, datasetId, plan: { kind: "update", where: unpaid, set: { status: "Overdue" } } });
    expect(res.affected).toBe(2);
    expect((await rowsOf(db, datasetId)).map((r) => r.status)).toEqual(["Overdue", "Paid", "Overdue"]);
    const log = tables.dataset_changes.find((c) => c.id === res.changeId)!;
    expect(log).toMatchObject({ kind: "update", affected: 2, actor: "user" });
    const stored = log.changes as { rowId: string; before: RowData; after: RowData }[];
    expect(stored.map((c) => c.before.status)).toEqual(["Unpaid", "Unpaid"]);
    expect(tables.dataset_rows.map((r) => r.id)).toContain(stored[0].rowId);
  });

  it("validates again at apply time and rejects bad plans without writing", async () => {
    const { db, datasetId, tables } = await setup();
    await expect(applyAction(db, { ...base, datasetId, plan: { kind: "update", where: unpaid, set: { amount: "lots" } } })).rejects.toBeInstanceOf(PlanError);
    await expect(applyAction(db, { ...base, datasetId, plan: { kind: "update", where: unpaid, set: { nope: 1 } } })).rejects.toBeInstanceOf(PlanError);
    expect(tables.dataset_changes).toHaveLength(1);
  });

  it("refuses no-op changes", async () => {
    const { db, datasetId } = await setup();
    await expect(applyAction(db, { ...base, datasetId, plan: { kind: "update", where: unpaid, set: { status: "Unpaid" } } })).rejects.toBeInstanceOf(NothingToChangeError);
    await expect(applyAction(db, { ...base, datasetId, plan: { kind: "delete", where: { filters: [{ column: "name", op: "eq", value: "zzz" }], match: "all" } } })).rejects.toBeInstanceOf(NothingToChangeError);
  });

  it("inserts rows with new ids and positions, updating row_count", async () => {
    const { db, datasetId } = await setup();
    const res = await applyActionDetailed(db, { ...base, datasetId, plan: { kind: "insert", rows: [{ name: "D", amount: "$5" }, { name: "E" }] } });
    expect(res.affected).toBe(2);
    const rows = await loadAllRows(db, datasetId);
    expect(rows.map((r) => [r.position, r.data.name])).toEqual([[0, "A"], [1, "B"], [2, "C"], [3, "D"], [4, "E"]]);
    expect(rows[3].data.amount).toBe(5);
    expect((await getDataset(db, datasetId))?.rowCount).toBe(5);
  });

  it("enforces the plan's row limit for inserts", async () => {
    const f = fakeDb("free");
    const many: RowData[] = Array.from({ length: 499 }, (_, i) => ({ name: `n${i}`, status: null, amount: null }));
    const id = await createDatasetFromRows(f.db, { ownerId: "owner", name: "Big", sourceFilename: null, columns, rows: many, summary: "x" });
    await applyAction(f.db, { ...base, datasetId: id, plan: { kind: "insert", rows: [{ name: "last" }] } });
    const err = await applyAction(f.db, { ...base, datasetId: id, plan: { kind: "insert", rows: [{ name: "over" }] } }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RowLimitError);
    expect(err).toMatchObject({ used: 501, max: 500 });
    await expect(buildPreview(f.db, id, { kind: "insert", rows: [{ name: "over" }] }, "owner")).rejects.toBeInstanceOf(RowLimitError);
  });

  it("logs a partial write when a later batch fails, so it can still be undone", async () => {
    const many: RowData[] = Array.from({ length: 700 }, (_, i) => ({ name: `n${i}`, status: "x", amount: null }));
    const f = fakeDb("pro", (t, op, call) => t === "dataset_rows" && op === "upsert" && call === 2);
    const id = await createDatasetFromRows(f.db, { ownerId: "owner", name: "Big", sourceFilename: null, columns, rows: many, summary: "x" });
    await expect(applyAction(f.db, { ...base, datasetId: id, plan: { kind: "update", where: { filters: [], match: "all", all: true }, set: { status: "y" } } })).rejects.toThrow();
    const log = f.tables.dataset_changes.find((c) => c.kind === "update")!;
    expect(log.affected).toBe(300);
    expect(String(log.summary)).toContain("partly applied");
    const undone = await undoChange(f.db, { ownerId: "owner", datasetId: id, changeId: log.id as string });
    expect(undone.affected).toBe(300);
    expect((await rowsOf(f.db, id)).every((r) => r.status === "x")).toBe(true);
  });

  it("reverts the writes if the change cannot be logged", async () => {
    const f = fakeDb("free", (t, op, call) => t === "dataset_changes" && op === "insert" && call === 2);
    const id = await createDatasetFromRows(f.db, { ownerId: "owner", name: "T", sourceFilename: null, columns, rows: seed, summary: "x" });
    await expect(applyAction(f.db, { ...base, datasetId: id, plan: { kind: "delete", where: unpaid } })).rejects.toThrow();
    expect(await rowsOf(f.db, id)).toEqual(seed);
  });
});

describe("store: undo", () => {
  it("undo of update restores the recorded before values", async () => {
    const { db, datasetId, tables } = await setup();
    const { changeId } = await applyAction(db, { ...base, datasetId, plan: { kind: "update", where: unpaid, set: { status: "Overdue", amount: 99 } } });
    const undo = await undoChange(db, { ownerId: "owner", datasetId, changeId });
    expect(undo.affected).toBe(2);
    expect(await rowsOf(db, datasetId)).toEqual(seed);
    expect(tables.dataset_changes.find((c) => c.id === changeId)?.undone_at).toBeTruthy();
    expect(tables.dataset_changes.find((c) => c.id === undo.changeId)).toMatchObject({ kind: "undo", actor: "user", affected: 2 });
  });

  it("undo of delete re-inserts the same ids, positions and data", async () => {
    const { db, datasetId } = await setup();
    const before = await loadAllRows(db, datasetId);
    const { changeId } = await applyAction(db, { ...base, datasetId, plan: { kind: "delete", where: unpaid } });
    expect(await loadAllRows(db, datasetId)).toHaveLength(1);
    expect((await getDataset(db, datasetId))?.rowCount).toBe(1);
    await undoChange(db, { ownerId: "owner", datasetId, changeId });
    const after = await loadAllRows(db, datasetId);
    expect(after.map((r) => [r.id, r.position, r.data])).toEqual(before.map((r) => [r.id, r.position, r.data]));
    expect((await getDataset(db, datasetId))?.rowCount).toBe(3);
  });

  it("undo of insert deletes exactly the inserted rows", async () => {
    const { db, datasetId } = await setup();
    const { changeId } = await applyAction(db, { ...base, datasetId, plan: { kind: "insert", rows: [{ name: "D" }, { name: "E" }] } });
    const undo = await undoChange(db, { ownerId: "owner", datasetId, changeId });
    expect(undo.affected).toBe(2);
    expect(await rowsOf(db, datasetId)).toEqual(seed);
    expect((await getDataset(db, datasetId))?.rowCount).toBe(3);
  });

  it("cannot be undone twice, and imports/undo records are not undoable", async () => {
    const { db, datasetId, tables } = await setup();
    const { changeId } = await applyAction(db, { ...base, datasetId, plan: { kind: "delete", where: unpaid } });
    const undo = await undoChange(db, { ownerId: "owner", datasetId, changeId });
    await expect(undoChange(db, { ownerId: "owner", datasetId, changeId })).rejects.toBeInstanceOf(AlreadyUndoneError);
    await expect(undoChange(db, { ownerId: "owner", datasetId, changeId: undo.changeId })).rejects.toBeInstanceOf(NotUndoableError);
    const importId = tables.dataset_changes.find((c) => c.kind === "import")!.id as string;
    await expect(undoChange(db, { ownerId: "owner", datasetId, changeId: importId })).rejects.toBeInstanceOf(NotUndoableError);
  });

  it("restores the recorded before even after a later edit (documented behaviour), and skips rows deleted since", async () => {
    const { db, datasetId } = await setup();
    const first = await applyAction(db, { ...base, datasetId, plan: { kind: "update", where: unpaid, set: { status: "Overdue" } } });
    await applyAction(db, { ...base, datasetId, plan: { kind: "update", where: { filters: [{ column: "name", op: "eq", value: "A" }], match: "all" }, set: { status: "Paid" } } });
    await applyAction(db, { ...base, datasetId, plan: { kind: "delete", where: { filters: [{ column: "name", op: "eq", value: "C" }], match: "all" } } });
    const undo = await undoChange(db, { ownerId: "owner", datasetId, changeId: first.changeId });
    expect(undo.affected).toBe(1); // C was deleted since: it stays deleted
    expect((await rowsOf(db, datasetId)).map((r) => [r.name, r.status])).toEqual([["A", "Unpaid"], ["B", "Paid"]]);
  });

  it("releases the claim when the undo itself fails", async () => {
    const ins = fakeDb("free", (t, op, call) => t === "dataset_rows" && op === "insert" && call === 2);
    const id2 = await createDatasetFromRows(ins.db, { ownerId: "owner", name: "T", sourceFilename: null, columns, rows: seed, summary: "x" });
    const del = await applyAction(ins.db, { ...base, datasetId: id2, plan: { kind: "delete", where: unpaid } });
    await expect(undoChange(ins.db, { ownerId: "owner", datasetId: id2, changeId: del.changeId })).rejects.toThrow();
    expect(ins.tables.dataset_changes.find((c) => c.id === del.changeId)?.undone_at).toBeNull();
  });
});

describe("store: dataset updates", () => {
  it("renames and relabels, and re-types values that fit", async () => {
    const f = fakeDb();
    const cols: Column[] = [{ key: "v", label: "V", type: "text" }];
    const id = await createDatasetFromRows(f.db, { ownerId: "owner", name: "T", sourceFilename: null, columns: cols, rows: [{ v: "1,200" }, { v: "n/a" }], summary: "x" });
    const ds = await updateDataset(f.db, { ownerId: "owner", datasetId: id, name: " New ", columns: [{ key: "v", label: "Value", type: "number" }] });
    expect(ds.name).toBe("New");
    expect(ds.columns).toEqual([{ key: "v", label: "Value", type: "number" }]);
    expect(await rowsOf(f.db, id)).toEqual([{ v: 1200 }, { v: "n/a" }]);
  });

  it("adds a column at the end and keeps existing rows", async () => {
    const f = fakeDb();
    const cols: Column[] = [{ key: "v", label: "V", type: "text" }];
    const id = await createDatasetFromRows(f.db, { ownerId: "owner", name: "T", sourceFilename: null, columns: cols, rows: [{ v: "a" }], summary: "x" });
    const ds = await updateDataset(f.db, {
      ownerId: "owner",
      datasetId: id,
      columns: [
        { key: "v", label: "V", type: "text" },
        { key: "notes", label: "Notes", type: "text" },
      ],
    });
    expect(ds.columns.map((c) => c.key)).toEqual(["v", "notes"]);
    expect(await rowsOf(f.db, id)).toEqual([{ v: "a" }]);
  });

  it("removes a column but keeps its values so Undo can bring them back", async () => {
    const { db, datasetId } = await setup();
    const before = (await getDataset(db, datasetId))!.columns;
    const removed = await updateDataset(db, { ownerId: "owner", datasetId, columns: before.slice(0, -1) });
    expect(removed.columns).toHaveLength(before.length - 1);
    const restored = await updateDataset(db, { ownerId: "owner", datasetId, columns: before });
    expect(restored.columns.map((c) => c.key)).toEqual(before.map((c) => c.key));
  });

  it("lets the assistant add and delete a column, with a preview and a working Undo", async () => {
    const { db, datasetId } = await setup();
    const before = (await getDataset(db, datasetId))!.columns;

    const addPreview = await buildPreview(db, datasetId, { kind: "add_column", column: { label: "Priority", type: "text" } } as never);
    expect(addPreview).toMatchObject({ affected: 3, changes: [], summary: 'Add a text column called "Priority"' });
    const added = await applyActionDetailed(db, { ...base, actor: "assistant", datasetId, plan: { kind: "add_column", column: { label: "Priority", type: "text" } } as never });
    const withNew = (await getDataset(db, datasetId))!.columns;
    expect(withNew.map((c) => c.label)).toEqual([...before.map((c) => c.label), "Priority"]);

    await undoChange(db, { ownerId: "owner", datasetId, changeId: added.changeId });
    expect((await getDataset(db, datasetId))!.columns.map((c) => c.key)).toEqual(before.map((c) => c.key));

    const victim = before[before.length - 1];
    const removed = await applyActionDetailed(db, { ...base, actor: "assistant", datasetId, plan: { kind: "delete_column", column: victim.label } as never });
    expect((await getDataset(db, datasetId))!.columns.map((c) => c.key)).not.toContain(victim.key);
    expect(await rowsOf(db, datasetId)).toHaveLength(3);
    await undoChange(db, { ownerId: "owner", datasetId, changeId: removed.changeId });
    expect((await getDataset(db, datasetId))!.columns.map((c) => c.key)).toContain(victim.key);
    await expect(undoChange(db, { ownerId: "owner", datasetId, changeId: removed.changeId })).rejects.toThrow();
  });

  it("refuses a duplicate column name and deleting the last column", async () => {
    const { db, datasetId } = await setup();
    const current = (await getDataset(db, datasetId))!.columns;
    await expect(applyAction(db, { ...base, datasetId, plan: { kind: "add_column", column: { label: current[0].label, type: "text" } } as never })).rejects.toBeInstanceOf(PlanError);
    await updateDataset(db, { ownerId: "owner", datasetId, columns: [current[0]] });
    await expect(applyAction(db, { ...base, datasetId, plan: { kind: "delete_column", column: current[0].key } as never })).rejects.toBeInstanceOf(PlanError);
  });

  it("refuses a new or renamed column whose name another column already has, ignoring case", async () => {
    const { db, datasetId } = await setup();
    const current = (await getDataset(db, datasetId))!.columns;
    const clash = current[0].label.toUpperCase();
    await expect(updateDataset(db, { ownerId: "owner", datasetId, columns: [...current, { key: "extra", label: clash, type: "text" }] })).rejects.toBeInstanceOf(PlanError);
    if (current.length > 1) {
      const renamed = current.map((c, i) => (i === 1 ? { ...c, label: ` ${current[0].label} ` } : c));
      await expect(updateDataset(db, { ownerId: "owner", datasetId, columns: renamed })).rejects.toBeInstanceOf(PlanError);
    }
    // Keeping every existing name as it is stays allowed.
    await expect(updateDataset(db, { ownerId: "owner", datasetId, columns: current })).resolves.toBeTruthy();
  });

  it("refuses an empty column list, a repeated key or an odd key", async () => {
    const { db, datasetId } = await setup();
    await expect(updateDataset(db, { ownerId: "owner", datasetId, columns: [] })).rejects.toBeInstanceOf(PlanError);
    const current = (await getDataset(db, datasetId))!.columns;
    await expect(updateDataset(db, { ownerId: "owner", datasetId, columns: [...current, { key: "bad key!", label: "Z", type: "text" }] })).rejects.toBeInstanceOf(PlanError);
    await expect(
      updateDataset(db, { ownerId: "owner", datasetId, columns: [...current, { key: "extra", label: "A", type: "text" }, { key: "extra", label: "B", type: "text" }] }),
    ).rejects.toBeInstanceOf(PlanError);
  });
});

describe("parseColumns currency", () => {
  it("keeps a well-formed currency on currency columns and drops it everywhere else", async () => {
    const { parseColumns } = await import("./store");
    const cols = parseColumns([
      { key: "amount", label: "Amount", type: "currency", currency: "PKR" },
      { key: "bad", label: "Bad", type: "currency", currency: "pkr; drop table" },
      { key: "qty", label: "Qty", type: "number", currency: "USD" },
      { key: "old", label: "Old", type: "currency" },
    ]);
    expect(cols[0]).toEqual({ key: "amount", label: "Amount", type: "currency", currency: "PKR" });
    expect(cols[1].currency).toBeUndefined();
    expect(cols[2].currency).toBeUndefined();
    expect(cols[3]).toEqual({ key: "old", label: "Old", type: "currency" });
  });
});

/** Count how many table-wide page reads (`range`) and sample reads a function triggers. */
function spyOnReads(db: Db) {
  const reads = { pages: 0 };
  const raw = db as unknown as { from: (t: string) => { range: (a: number, b: number) => unknown } };
  const from = raw.from.bind(raw);
  raw.from = (table: string) => {
    const q = from(table);
    const range = q.range.bind(q);
    q.range = (a: number, b: number) => {
      if (table === "dataset_rows") reads.pages++;
      return range(a, b);
    };
    return q;
  };
  return reads;
}

describe("store: reads only what a change needs", () => {
  it("edits one row by id without reading the whole table", async () => {
    const { db, datasetId, tables } = await setup();
    const rowId = tables.dataset_rows[1].id as string;
    const reads = spyOnReads(db);
    const dataset = await getDataset(db, datasetId);
    const row = (await loadAllRows(db, datasetId)).find((r) => r.id === rowId)!;
    reads.pages = 0;

    const res = await applyActionDetailed(db, {
      ...base,
      datasetId,
      dataset: dataset!,
      rows: [row],
      plan: { kind: "update", where: { filters: [{ column: ROW_ID_COLUMN, op: "eq", value: rowId }], match: "all" }, set: { status: "Overdue" } },
    });
    expect(res.affected).toBe(1);
    expect(reads.pages).toBe(0);
    expect((await rowsOf(db, datasetId)).map((r) => r.status)).toEqual(["Unpaid", "Overdue", "Unpaid"]);
    expect((await getDataset(db, datasetId))?.rowCount).toBe(3);
  });

  it("loads just the one row when an id edit arrives without preloaded rows", async () => {
    const { db, datasetId, tables } = await setup();
    const rowId = tables.dataset_rows[2].id as string;
    const reads = spyOnReads(db);
    const res = await applyActionDetailed(db, {
      ...base,
      datasetId,
      plan: { kind: "delete", where: { filters: [{ column: ROW_ID_COLUMN, op: "eq", value: rowId }], match: "all" } },
    });
    expect(res.affected).toBe(1);
    expect(reads.pages).toBe(0);
    expect(await rowsOf(db, datasetId)).toHaveLength(2);
    expect((await getDataset(db, datasetId))?.rowCount).toBe(2);
  });

  it("inserts without reading the table and still continues positions and enforces the limit", async () => {
    const { db, datasetId } = await setup();
    const reads = spyOnReads(db);
    await applyActionDetailed(db, { ...base, datasetId, rowLimit: 4, plan: { kind: "insert", rows: [{ name: "D" }] } });
    expect(reads.pages).toBe(0);
    reads.pages = 0;
    expect((await loadAllRows(db, datasetId)).map((r) => r.position)).toEqual([0, 1, 2, 3]);
    await expect(applyActionDetailed(db, { ...base, datasetId, rowLimit: 4, plan: { kind: "insert", rows: [{ name: "E" }] } })).rejects.toBeInstanceOf(RowLimitError);
    await expect(buildPreview(db, datasetId, { kind: "insert", rows: [{ name: "E" }] }, "owner", { rowLimit: 4 })).rejects.toBeInstanceOf(RowLimitError);
  });

  it("previews with the dataset the caller already has", async () => {
    const { db, datasetId } = await setup();
    const dataset = await getDataset(db, datasetId);
    const p = await buildPreview(db, datasetId, { kind: "update", where: unpaid, set: { status: "Overdue" } }, "owner", { dataset: dataset! });
    expect(p.affected).toBe(2);
  });
});

describe("loadAllRows paging", () => {
  async function big(count: number) {
    const f = fakeDb("pro");
    const many: RowData[] = Array.from({ length: count }, (_, i) => ({ name: `n${i}`, status: "x", amount: i }));
    const id = await createDatasetFromRows(f.db, { ownerId: "owner", name: "Big", sourceFilename: null, columns, rows: many, summary: "x" });
    return { ...f, id };
  }

  it("returns every row in order whatever the row-count hint says", async () => {
    const { db, id } = await big(2500);
    const sequential = await loadAllRows(db, id);
    expect(sequential).toHaveLength(2500);
    expect(sequential.map((r) => r.position)).toEqual(Array.from({ length: 2500 }, (_, i) => i));
    // Exact, too-small and too-large hints all give the identical, complete result.
    for (const hint of [2500, 1500, 1001, 9000, 500]) {
      expect(await loadAllRows(db, id, hint)).toEqual(sequential);
    }
  });

  it("handles a table that is an exact multiple of the page size", async () => {
    const { db, id } = await big(2000);
    expect(await loadAllRows(db, id, 2000)).toHaveLength(2000);
    expect(await loadAllRows(db, id, 1000)).toHaveLength(2000);
  });
});

describe("loadFirstRows", () => {
  it("returns only the first rows in display order", async () => {
    const { db, datasetId } = await setup();
    expect((await loadFirstRows(db, datasetId, 2)).map((r) => r.data.name)).toEqual(["A", "B"]);
    expect(await loadFirstRows(db, datasetId, 50)).toHaveLength(3);
  });
});

describe("dataset URL names (slugs)", () => {
  const make = (db: Db, name: string, ownerId = "owner") =>
    createDatasetFromRows(db, { ownerId, name, sourceFilename: null, columns, rows: seed, summary: "x" });

  it("gives each dataset a readable name, numbering duplicates", async () => {
    const f = fakeDb();
    const a = await make(f.db, "Customers & invoices");
    const b = await make(f.db, "Customers & invoices");
    const c = await make(f.db, "Customers & invoices");
    expect((await getDataset(f.db, a))?.slug).toBe("customers-and-invoices");
    expect((await getDataset(f.db, b))?.slug).toBe("customers-and-invoices-2");
    expect((await getDataset(f.db, c))?.slug).toBe("customers-and-invoices-3");
  });

  it("lets different owners use the same name", async () => {
    const f = fakeDb();
    await make(f.db, "Sales", "owner");
    const other = await make(f.db, "Sales", "someone-else");
    expect((await getDataset(f.db, other))?.slug).toBe("sales");
  });

  it("finds a dataset by its slug and rejects anything that is not one", async () => {
    const f = fakeDb();
    const id = await make(f.db, "Shop orders");
    expect((await getDatasetBySlug(f.db, "shop-orders"))?.id).toBe(id);
    expect(await getDatasetBySlug(f.db, "nope")).toBeNull();
    expect(await getDatasetBySlug(f.db, "../etc")).toBeNull();
    expect(await getDatasetBySlug(f.db, id)).toBeNull();
  });

  it("moves the URL with a rename, keeps it unique, and frees the old name", async () => {
    const f = fakeDb();
    const a = await make(f.db, "Sales");
    const b = await make(f.db, "Costs");
    const renamed = await updateDataset(f.db, { ownerId: "owner", datasetId: a, name: "Costs" });
    expect(renamed.name).toBe("Costs");
    expect(renamed.slug).toBe("costs-2");
    expect((await getDataset(f.db, b))?.slug).toBe("costs");
    // "Sales" is free again.
    const again = await make(f.db, "Sales");
    expect((await getDataset(f.db, again))?.slug).toBe("sales");
  });

  it("keeps the address when the name does not change or only the columns do", async () => {
    const f = fakeDb();
    const id = await make(f.db, "Sales");
    const same = await updateDataset(f.db, { ownerId: "owner", datasetId: id, name: "Sales" });
    expect(same.slug).toBe("sales");
    const relabelled = await updateDataset(f.db, { ownerId: "owner", datasetId: id, columns: columns.map((c) => ({ ...c, label: `${c.label}!` })) });
    expect(relabelled.slug).toBe("sales");
  });

  it("does not collide with its own slug when only the capitalisation changes", async () => {
    const f = fakeDb();
    const id = await make(f.db, "Sales");
    const renamed = await updateDataset(f.db, { ownerId: "owner", datasetId: id, name: "SALES" });
    expect(renamed.slug).toBe("sales");
  });
});

describe("store: preview fingerprint", () => {
  it("applies when the data still matches the preview", async () => {
    const { db, datasetId } = await setup();
    const plan = { kind: "update" as const, where: unpaid, set: { status: "Overdue" } };
    const preview = await buildPreview(db, datasetId, plan, "owner");
    expect(preview.fingerprint).toBeTruthy();
    await expect(applyAction(db, { ...base, datasetId, plan, expectFingerprint: preview.fingerprint })).resolves.toMatchObject({ affected: preview.affected });
  });

  it("refuses with a stale-preview error when a row changed after the preview", async () => {
    const { db, datasetId } = await setup();
    const plan = { kind: "update" as const, where: unpaid, set: { status: "Overdue" } };
    const preview = await buildPreview(db, datasetId, plan, "owner");
    // Someone edits one of the matching rows in between.
    const [first] = (await loadAllRows(db, datasetId)).filter((r) => r.data.status === "Unpaid");
    await applyAction(db, { ...base, datasetId, plan: { kind: "update", where: { filters: [{ column: ROW_ID_COLUMN, op: "eq", value: first.id }], match: "all" }, set: { amount: 1 } } });
    await expect(applyAction(db, { ...base, datasetId, plan, expectFingerprint: preview.fingerprint })).rejects.toBeInstanceOf(StalePreviewError);
    expect((await rowsOf(db, datasetId)).filter((r) => r.status === "Overdue")).toHaveLength(0);
  });

  it("does not check anything when no fingerprint is sent", async () => {
    const { db, datasetId } = await setup();
    await expect(applyAction(db, { ...base, datasetId, plan: { kind: "update", where: unpaid, set: { status: "Overdue" } } })).resolves.toBeTruthy();
  });
});

describe("store: workbook tabs", () => {
  async function importTab(db: Db, name: string, workbook?: { id: string; tabName: string; position: number }) {
    return createDatasetFromRows(db, { ownerId: "owner", name, sourceFilename: "book.xlsx", columns, rows: seed, summary: "Imported", ...(workbook ? { workbook } : {}) });
  }

  it("lists the tabs of a workbook in tab order, from any one of them", async () => {
    const f = fakeDb("pro");
    const wb = randomUUID();
    const orders = await importTab(f.db, "Book - Orders", { id: wb, tabName: "Orders", position: 1 });
    const customers = await importTab(f.db, "Book - Customers", { id: wb, tabName: "Customers", position: 0 });
    await importTab(f.db, "Unrelated");
    for (const from of [orders, customers]) {
      const tabs = await listWorkbookTabs(f.db, from);
      expect(tabs.map((t) => [t.id, t.label, t.rowCount])).toEqual([
        [customers, "Customers", seed.length],
        [orders, "Orders", seed.length],
      ]);
    }
  });

  it("gives no tabs to an ordinary spreadsheet, an unknown id, or a failed read", async () => {
    const f = fakeDb("pro");
    const plain = await importTab(f.db, "Plain");
    expect(await listWorkbookTabs(f.db, plain)).toEqual([]);
    expect(await listWorkbookTabs(f.db, randomUUID())).toEqual([]);
    expect(await listWorkbookTabs(f.db, "not-an-id")).toEqual([]);
    const broken = fakeDb("pro", (table, op) => table === "datasets" && op === "select");
    expect(await listWorkbookTabs(broken.db, randomUUID())).toEqual([]);
  });

  it("falls back to the spreadsheet's name when a tab has no name of its own", async () => {
    const f = fakeDb("pro");
    const wb = randomUUID();
    const first = await importTab(f.db, "Book - Sheet 1", { id: wb, tabName: "  ", position: 0 });
    await importTab(f.db, "Book - Sheet 2", { id: wb, tabName: "Two", position: 1 });
    expect((await listWorkbookTabs(f.db, first)).map((t) => t.label)).toEqual(["Book - Sheet 1", "Two"]);
  });

  describe("adding, renaming and removing tabs", () => {
    const labels = async (db: Db, id: string) => (await listWorkbookTabs(db, id)).map((t) => t.label);

    it("turns a spreadsheet on its own into the first tab of a workbook when a tab is added", async () => {
      const f = fakeDb("pro");
      const plain = await importTab(f.db, "Plain");
      const added = await addTab(f.db, { ownerId: "owner", datasetId: plain, name: "  Orders  ", columns });
      expect(added.tabName).toBe("Orders");
      expect(await labels(f.db, plain)).toEqual(["Plain", "Orders"]);
      const created = await getDataset(f.db, added.id);
      // An imported spreadsheet is named after its file, so the tab is too.
      expect(created?.name).toBe("book - Orders");
      expect(created?.rowCount).toBe(0);
      expect(created?.columns).toEqual(columns);
    });

    it("puts each new tab after the last one, from any tab of the workbook", async () => {
      const f = fakeDb("pro");
      const wb = randomUUID();
      const a = await importTab(f.db, "Book - A", { id: wb, tabName: "A", position: 0 });
      const b = await importTab(f.db, "Book - B", { id: wb, tabName: "B", position: 1 });
      await addTab(f.db, { ownerId: "owner", datasetId: a, name: "C", columns });
      await addTab(f.db, { ownerId: "owner", datasetId: b, name: "D", columns });
      expect(await labels(f.db, a)).toEqual(["A", "B", "C", "D"]);
    });

    it("refuses a tab name that is empty or already used (capitals do not matter), and a full workbook", async () => {
      const f = fakeDb("pro");
      const plain = await importTab(f.db, "Plain");
      await addTab(f.db, { ownerId: "owner", datasetId: plain, name: "Orders", columns });
      await expect(addTab(f.db, { ownerId: "owner", datasetId: plain, name: "orders", columns })).rejects.toBeInstanceOf(PlanError);
      await expect(addTab(f.db, { ownerId: "owner", datasetId: plain, name: "plain", columns })).rejects.toBeInstanceOf(PlanError);
      await expect(addTab(f.db, { ownerId: "owner", datasetId: plain, name: "   ", columns })).rejects.toBeInstanceOf(PlanError);
      expect(await labels(f.db, plain)).toEqual(["Plain", "Orders"]);
    });

    it("renames a tab's label and leaves the spreadsheet's own name and address alone", async () => {
      const f = fakeDb("pro");
      const wb = randomUUID();
      const a = await importTab(f.db, "Book - A", { id: wb, tabName: "A", position: 0 });
      await importTab(f.db, "Book - B", { id: wb, tabName: "B", position: 1 });
      const before = await getDataset(f.db, a);
      await renameTab(f.db, { ownerId: "owner", datasetId: a, name: " Customers " });
      expect(await labels(f.db, a)).toEqual(["Customers", "B"]);
      const after = await getDataset(f.db, a);
      expect([after?.name, after?.slug]).toEqual([before?.name, before?.slug]);
      await expect(renameTab(f.db, { ownerId: "owner", datasetId: a, name: "b" })).rejects.toBeInstanceOf(PlanError);
      // Keeping its own name is not a clash.
      await expect(renameTab(f.db, { ownerId: "owner", datasetId: a, name: "customers" })).resolves.toBeTruthy();
    });

    it("renames an ordinary spreadsheet itself, since it has no tab", async () => {
      const f = fakeDb("pro");
      const plain = await importTab(f.db, "Plain");
      const updated = await renameTab(f.db, { ownerId: "owner", datasetId: plain, name: "Renamed" });
      expect(updated.name).toBe("Renamed");
    });

    it("takes a tab out with its rows, and a lone tab left behind becomes an ordinary spreadsheet", async () => {
      const f = fakeDb("pro");
      const wb = randomUUID();
      const a = await importTab(f.db, "Book - A", { id: wb, tabName: "A", position: 0 });
      const b = await importTab(f.db, "Book - B", { id: wb, tabName: "B", position: 1 });
      const c = await importTab(f.db, "Book - C", { id: wb, tabName: "C", position: 2 });
      await deleteDataset(f.db, b);
      expect(await labels(f.db, a)).toEqual(["A", "C"]);
      await deleteDataset(f.db, c);
      expect(await labels(f.db, a)).toEqual([]);
      expect(await getDataset(f.db, a)).not.toBeNull();
      expect(await getDataset(f.db, b)).toBeNull();
    });

    it("still deletes a spreadsheet when the workbook columns cannot be read", async () => {
      const f = fakeDb("pro", (table, op, call) => table === "datasets" && op === "select" && call === 2);
      const plain = await importTab(f.db, "Plain");
      await expect(deleteDataset(f.db, plain)).resolves.toBeUndefined();
    });
  });
});
