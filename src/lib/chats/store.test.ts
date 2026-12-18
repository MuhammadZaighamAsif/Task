import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { NotFoundError } from "@/lib/data/errors";
import type { Db } from "@/lib/data/store";
import { ChatTooLargeError, ChatsUnavailableError, EmptyChatError } from "./errors";
import { MAX_THREAD_BYTES } from "./limits";
import { createThread, deleteThread, getThread, listThreads, updateThread } from "./store";

type Rec = Record<string, unknown>;
type Filter = { kind: "eq" | "is" | "in"; col: string; val: unknown };

/** A tiny in-memory stand-in for the parts of the Supabase client the chat store uses (RLS: owner-only). */
function fakeDb(shared: Record<string, Rec[]>, user = "owner", failWith?: { code?: string; message: string }) {
  let tick = 0;
  class Q {
    private filters: Filter[] = [];
    private op: "select" | "insert" | "update" | "delete" = "select";
    private payload: Rec | null = null;
    private cols = "*";
    private returning = false;
    private orders: { col: string; asc: boolean }[] = [];
    private lim = Infinity;
    private mode: "many" | "maybe" | "single" = "many";
    constructor(private table: string) {}
    select(cols = "*") {
      if (this.op === "select") this.cols = cols;
      else {
        this.returning = true;
        this.cols = cols;
      }
      return this;
    }
    insert(p: Rec) { this.op = "insert"; this.payload = p; return this; }
    update(p: Rec) { this.op = "update"; this.payload = p; return this; }
    delete() { this.op = "delete"; return this; }
    eq(col: string, val: unknown) { this.filters.push({ kind: "eq", col, val }); return this; }
    is(col: string, val: unknown) { this.filters.push({ kind: "is", col, val }); return this; }
    in(col: string, val: unknown[]) { this.filters.push({ kind: "in", col, val }); return this; }
    order(col: string, o?: { ascending?: boolean }) { this.orders.push({ col, asc: o?.ascending !== false }); return this; }
    limit(n: number) { this.lim = n; return this; }
    returns() { return this; }
    maybeSingle() { this.mode = "maybe"; return this; }
    single() { this.mode = "single"; return this; }
    private match(r: Rec) {
      if (r.owner_id !== user) return false; // row-level security
      return this.filters.every((f) =>
        f.kind === "in" ? (f.val as unknown[]).includes(r[f.col]) : f.kind === "is" ? (r[f.col] ?? null) === f.val : r[f.col] === f.val,
      );
    }
    private run(): { data: unknown; error: { message: string; code?: string } | null } {
      if (failWith && this.table === "chat_threads") return { data: null, error: failWith };
      const rows = shared[this.table];
      const now = new Date(Date.UTC(2026, 0, 1) + ++tick * 1000).toISOString();
      const withCount = (r: Rec): Rec => ({ ...r, message_count: Array.isArray(r.messages) ? r.messages.length : 0 });
      const pick = (r: Rec) => {
        const full = withCount(r);
        return this.cols === "*" ? full : Object.fromEntries(this.cols.split(",").map((c) => c.trim()).map((c) => [c, full[c]]));
      };
      let out: Rec[] = [];
      if (this.op === "insert") {
        const rec: Rec = { id: randomUUID(), created_at: now, updated_at: now, ...this.payload };
        rows.push(rec);
        out = [rec];
      } else if (this.op === "update") {
        out = rows.filter((r) => this.match(r));
        out.forEach((r) => Object.assign(r, this.payload, { updated_at: now }));
      } else if (this.op === "delete") {
        out = rows.filter((r) => this.match(r));
        shared[this.table] = rows.filter((r) => !out.includes(r));
      } else {
        out = rows.filter((r) => this.match(r));
        for (const o of [...this.orders].reverse()) {
          out.sort((a, b) => ((a[o.col] as string) > (b[o.col] as string) ? 1 : (a[o.col] as string) < (b[o.col] as string) ? -1 : 0) * (o.asc ? 1 : -1));
        }
        out = out.slice(0, this.lim);
      }
      const shaped = this.op === "select" || this.returning ? out.map(pick) : null;
      if (this.mode !== "many") {
        if (!shaped || shaped.length === 0) return this.mode === "single" ? { data: null, error: { message: "no rows" } } : { data: null, error: null };
        return { data: shaped[0], error: null };
      }
      return { data: shaped, error: null };
    }
    then<T>(resolve: (v: ReturnType<Q["run"]>) => T) { return Promise.resolve(this.run()).then(resolve); }
  }
  return { from: (t: string) => new Q(t) } as unknown as Db;
}

const tables = () => ({ chat_threads: [] as Rec[], datasets: [] as Rec[] });
const msgs = (text = "show unpaid invoices") => [
  { id: "m1", role: "user", content: text },
  { id: "m2", role: "assistant", content: "Here they are." },
];
const base = { ownerId: "owner", plan: "free" as const, datasetId: null };

describe("chat store: create and read", () => {
  it("saves a general conversation with a title from the first user message", async () => {
    const shared = tables();
    const db = fakeDb(shared);
    const t = await createThread(db, { ...base, messages: msgs() });
    expect(t).toMatchObject({ title: "Show unpaid invoices", messageCount: 2 });
    expect(shared.chat_threads[0]).toMatchObject({ owner_id: "owner", dataset_id: null });

    const full = await getThread(db, "owner", t.id);
    expect(full.messages).toHaveLength(2);
    expect(full.datasetId).toBeNull();
  });

  it("drops invalid messages, refuses empty chats and oversized chats", async () => {
    const db = fakeDb(tables());
    const t = await createThread(db, { ...base, messages: [...msgs(), { nope: true }, 42] });
    expect(t.messageCount).toBe(2);
    await expect(createThread(db, { ...base, messages: [{ nope: true }] })).rejects.toBeInstanceOf(EmptyChatError);
    const huge = [{ id: "x", role: "user", content: "y".repeat(MAX_THREAD_BYTES + 10) }];
    await expect(createThread(db, { ...base, messages: huge })).rejects.toBeInstanceOf(ChatTooLargeError);
  });

  it("stores a pending preview as stale so it can never be confirmed later", async () => {
    const shared = tables();
    const db = fakeDb(shared);
    await createThread(db, { ...base, messages: msgs() });
    const stored = shared.chat_threads[0].messages as Rec[];
    expect(stored.every((m) => m.previewState !== "pending")).toBe(true);
  });

  it("only lists a conversation in its own context", async () => {
    const shared = tables();
    const datasetId = randomUUID();
    shared.datasets.push({ id: datasetId, owner_id: "owner" });
    const db = fakeDb(shared);
    await createThread(db, { ...base, messages: msgs("general question") });
    await createThread(db, { ...base, datasetId, messages: msgs("about the sheet") });

    expect((await listThreads(db, "owner", null)).map((t) => t.title)).toEqual(["General question"]);
    expect((await listThreads(db, "owner", datasetId)).map((t) => t.title)).toEqual(["About the sheet"]);
  });

  it("returns 404-style errors for another user's spreadsheet and conversation", async () => {
    const shared = tables();
    const datasetId = randomUUID();
    shared.datasets.push({ id: datasetId, owner_id: "someone-else" });
    const db = fakeDb(shared);
    await expect(createThread(db, { ...base, datasetId, messages: msgs() })).rejects.toBeInstanceOf(NotFoundError);
    await expect(listThreads(db, "owner", datasetId)).rejects.toBeInstanceOf(NotFoundError);

    const mine = await createThread(db, { ...base, messages: msgs() });
    const other = fakeDb(shared, "intruder");
    await expect(getThread(other, "intruder", mine.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(deleteThread(other, "intruder", mine.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getThread(db, "owner", "not-a-uuid")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("chat store: retention", () => {
  it("keeps the 5 most recent for free and deletes the oldest", async () => {
    const shared = tables();
    const db = fakeDb(shared);
    const ids: string[] = [];
    for (let i = 1; i <= 7; i++) ids.push((await createThread(db, { ...base, messages: msgs(`question ${i}`) })).id);
    const left = shared.chat_threads.map((r) => r.id);
    expect(left).toHaveLength(5);
    expect(left).toEqual(ids.slice(2));
    expect((await listThreads(db, "owner", null))[0].title).toBe("Question 7");
  });

  it("keeps more for pro and counts each context separately", async () => {
    const shared = tables();
    const datasetId = randomUUID();
    shared.datasets.push({ id: datasetId, owner_id: "owner" });
    const db = fakeDb(shared);
    for (let i = 0; i < 8; i++) await createThread(db, { ...base, plan: "pro", messages: msgs(`q${i}`) });
    expect(shared.chat_threads).toHaveLength(8);

    for (let i = 0; i < 6; i++) await createThread(db, { ...base, datasetId, messages: msgs(`d${i}`) });
    expect((await listThreads(db, "owner", datasetId)).length).toBe(5);
    expect((await listThreads(db, "owner", null)).length).toBe(8);
  });

  it("never prunes what it just saved", async () => {
    const shared = tables();
    const db = fakeDb(shared);
    const last = await (async () => {
      let t = await createThread(db, { ...base, messages: msgs("one") });
      for (let i = 0; i < 6; i++) t = await createThread(db, { ...base, messages: msgs(`n${i}`) });
      return t;
    })();
    expect(shared.chat_threads.map((r) => r.id)).toContain(last.id);
  });
});

describe("chat store: update and delete", () => {
  it("replaces messages without changing the title, and renames", async () => {
    const db = fakeDb(tables());
    const t = await createThread(db, { ...base, messages: msgs("first") });
    const next = [...msgs("first"), { id: "m3", role: "user", content: "and then?" }, { id: "m4", role: "assistant", content: "More." }];
    const updated = await updateThread(db, { ownerId: "owner", id: t.id, messages: next });
    expect(updated).toMatchObject({ title: "First", messageCount: 4 });

    const renamed = await updateThread(db, { ownerId: "owner", id: t.id, title: "  Quarterly   review " });
    expect(renamed.title).toBe("Quarterly review");
    expect(renamed.messageCount).toBe(4);
  });

  it("rejects an empty replacement and an unknown thread", async () => {
    const db = fakeDb(tables());
    const t = await createThread(db, { ...base, messages: msgs() });
    await expect(updateThread(db, { ownerId: "owner", id: t.id, messages: [{ bad: 1 }] })).rejects.toBeInstanceOf(EmptyChatError);
    await expect(updateThread(db, { ownerId: "owner", id: randomUUID(), title: "x" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("deletes a conversation", async () => {
    const shared = tables();
    const db = fakeDb(shared);
    const t = await createThread(db, { ...base, messages: msgs() });
    await deleteThread(db, "owner", t.id);
    expect(shared.chat_threads).toHaveLength(0);
    await expect(deleteThread(db, "owner", t.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("chat store: table missing", () => {
  it("reports history as unavailable instead of a generic failure", async () => {
    const db = fakeDb(tables(), "owner", { code: "PGRST205", message: "Could not find the table 'public.chat_threads'" });
    await expect(listThreads(db, "owner", null)).rejects.toBeInstanceOf(ChatsUnavailableError);
    await expect(createThread(db, { ...base, messages: msgs() })).rejects.toBeInstanceOf(ChatsUnavailableError);
  });
});
