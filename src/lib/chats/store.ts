import "server-only";

import { getDataset, isUuid, type Db } from "@/lib/data/store";
import { NotFoundError, StorageError } from "@/lib/data/errors";
import type { Plan } from "@/lib/plans";
import { ChatsUnavailableError } from "./errors";
import { chatRetention, threadsToPrune } from "./limits";
import { prepareMessages } from "./messages";
import { normalizeTitle } from "./title";
import type { ChatThread, ChatThreadSummary } from "./types";

const MAX_LISTED = 200;
const SUMMARY_FIELDS = "id, title, updated_at, message_count";
const THREAD_FIELDS = "id, dataset_id, title, messages, updated_at, message_count";

type SummaryRow = { id: string; title: string; updated_at: string; message_count: number };
type ThreadRow = SummaryRow & { dataset_id: string | null; messages: unknown };

// Postgres "undefined_table" and PostgREST "not in the schema cache": the migration isn't applied yet.
const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

function fail(context: string, error: { message: string; code?: string } | null): never {
  if (error?.code && MISSING_TABLE_CODES.has(error.code)) throw new ChatsUnavailableError();
  throw new StorageError(`${context}: ${error?.message ?? "unknown error"}`);
}

function toSummary(row: SummaryRow): ChatThreadSummary {
  return { id: row.id, title: row.title, updatedAt: row.updated_at, messageCount: row.message_count ?? 0 };
}

function toThread(row: ThreadRow): ChatThread {
  return {
    ...toSummary(row),
    datasetId: row.dataset_id,
    messages: Array.isArray(row.messages) ? row.messages : [],
  };
}

/** A conversation belongs to a spreadsheet the caller owns (RLS hides the rest), or to the general assistant. */
async function assertDatasetVisible(db: Db, datasetId: string | null): Promise<void> {
  if (datasetId === null) return;
  const dataset = await getDataset(db, datasetId);
  if (!dataset) throw new NotFoundError("We couldn't find that spreadsheet.");
}

/** Newest first. `datasetId` null lists the general assistant's conversations. */
export async function listThreads(db: Db, ownerId: string, datasetId: string | null): Promise<ChatThreadSummary[]> {
  await assertDatasetVisible(db, datasetId);
  const base = db.from("chat_threads").select(SUMMARY_FIELDS).eq("owner_id", ownerId);
  const { data, error } = await (datasetId === null ? base.is("dataset_id", null) : base.eq("dataset_id", datasetId))
    .order("updated_at", { ascending: false })
    .limit(MAX_LISTED)
    .returns<SummaryRow[]>();
  if (error) fail("listThreads", error);
  return (data ?? []).map(toSummary);
}

export async function getThread(db: Db, ownerId: string, id: string): Promise<ChatThread> {
  if (!isUuid(id)) throw new NotFoundError("We couldn't find that conversation.");
  const { data, error } = await db
    .from("chat_threads")
    .select(THREAD_FIELDS)
    .eq("id", id)
    .eq("owner_id", ownerId)
    .maybeSingle<ThreadRow>();
  if (error) fail("getThread", error);
  if (!data) throw new NotFoundError("We couldn't find that conversation.");
  return toThread(data);
}

/** Delete the oldest conversations beyond what the plan keeps. A failure here never fails the save. */
async function pruneOld(db: Db, ownerId: string, datasetId: string | null, plan: Plan, keepId: string): Promise<void> {
  try {
    const base = db.from("chat_threads").select("id, updated_at").eq("owner_id", ownerId);
    const { data, error } = await (datasetId === null ? base.is("dataset_id", null) : base.eq("dataset_id", datasetId))
      .order("updated_at", { ascending: false })
      .returns<{ id: string; updated_at: string }[]>();
    if (error) return;
    const stale = threadsToPrune(
      (data ?? []).map((t) => ({ id: t.id, updatedAt: t.updated_at })),
      chatRetention(plan),
      keepId,
    );
    if (stale.length === 0) return;
    await db.from("chat_threads").delete().eq("owner_id", ownerId).in("id", stale);
  } catch {
    // Housekeeping only: the next save tries again.
  }
}

export async function createThread(
  db: Db,
  input: { ownerId: string; plan: Plan; datasetId: string | null; messages: readonly unknown[] },
): Promise<ChatThreadSummary> {
  await assertDatasetVisible(db, input.datasetId);
  const prepared = prepareMessages(input.messages);
  const { data, error } = await db
    .from("chat_threads")
    .insert({
      owner_id: input.ownerId,
      dataset_id: input.datasetId,
      title: prepared.title,
      messages: prepared.messages,
    })
    .select(SUMMARY_FIELDS)
    .single<SummaryRow>();
  if (error || !data) fail("createThread", error);
  await pruneOld(db, input.ownerId, input.datasetId, input.plan, data.id);
  return toSummary(data);
}

/** Replace a conversation's messages and/or rename it. */
export async function updateThread(
  db: Db,
  input: { ownerId: string; id: string; messages?: readonly unknown[]; title?: string },
): Promise<ChatThreadSummary> {
  if (!isUuid(input.id)) throw new NotFoundError("We couldn't find that conversation.");
  const patch: { messages?: unknown[]; title?: string } = {};
  if (input.messages !== undefined) patch.messages = prepareMessages(input.messages).messages;
  if (input.title !== undefined) {
    const title = normalizeTitle(input.title);
    if (title) patch.title = title;
  }
  const { data, error } = await db
    .from("chat_threads")
    .update(patch)
    .eq("id", input.id)
    .eq("owner_id", input.ownerId)
    .select(SUMMARY_FIELDS)
    .maybeSingle<SummaryRow>();
  if (error) fail("updateThread", error);
  if (!data) throw new NotFoundError("We couldn't find that conversation.");
  return toSummary(data);
}

export async function deleteThread(db: Db, ownerId: string, id: string): Promise<void> {
  if (!isUuid(id)) throw new NotFoundError("We couldn't find that conversation.");
  const { data, error } = await db
    .from("chat_threads")
    .delete()
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select("id")
    .returns<{ id: string }[]>();
  if (error) fail("deleteThread", error);
  if (!data || data.length === 0) throw new NotFoundError("We couldn't find that conversation.");
}
