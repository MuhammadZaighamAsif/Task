import "server-only";

import { isPinKind, planKey, type PinKind } from "./pins";
import type { Db } from "./store";
import type { QueryPlan } from "./types";

export type PinRecord = { id: string; title: string; plan: QueryPlan; kind: PinKind | null; position: number };

type PinRow = { id: string; title: string; plan: QueryPlan; kind: string | null; position: number };

const COLUMNS = "id, title, plan, kind, position";

function toRecord(row: PinRow): PinRecord {
  return { id: row.id, title: row.title, plan: row.plan, kind: isPinKind(row.kind) ? row.kind : null, position: row.position };
}

/** The pins of one spreadsheet, in display order. RLS limits this to the caller's own sheets. */
export async function listPins(db: Db, datasetId: string): Promise<PinRecord[]> {
  const { data, error } = await db
    .from("pinned_charts")
    .select(COLUMNS)
    .eq("dataset_id", datasetId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`pins list failed: ${error.message}`);
  return ((data ?? []) as PinRow[]).map(toRecord);
}

/** Pin a chart. Pinning the same question twice returns the pin that already exists. */
export async function addPin(
  db: Db,
  input: { ownerId: string; datasetId: string; title: string; plan: QueryPlan; kind: PinKind | null; existing: PinRecord[] },
): Promise<PinRecord> {
  const key = planKey(input.plan);
  const same = input.existing.find((pin) => planKey(pin.plan) === key);
  if (same) return same;
  const position = input.existing.reduce((max, pin) => Math.max(max, pin.position), -1) + 1;
  const { data, error } = await db
    .from("pinned_charts")
    .insert({ dataset_id: input.datasetId, owner_id: input.ownerId, title: input.title, plan: input.plan, kind: input.kind, position })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(`pin create failed: ${error.message}`);
  return toRecord(data as PinRow);
}

export async function removePin(db: Db, datasetId: string, pinId: string): Promise<void> {
  const { error } = await db.from("pinned_charts").delete().eq("dataset_id", datasetId).eq("id", pinId);
  if (error) throw new Error(`pin remove failed: ${error.message}`);
}

export async function setPinKind(db: Db, datasetId: string, pinId: string, kind: PinKind | null): Promise<void> {
  const { error } = await db.from("pinned_charts").update({ kind }).eq("dataset_id", datasetId).eq("id", pinId);
  if (error) throw new Error(`pin update failed: ${error.message}`);
}
