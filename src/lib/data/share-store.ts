import "server-only";

import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { newShareToken, isShareToken } from "./share";
import type { Db } from "./store";
import type { SharedRow, SharedSheet } from "./share-store-types";
import type { CellValue, Column } from "./types";

/** The owner's link for a spreadsheet, or null when it is not shared. RLS limits this to the caller's own sheets. */
export async function getShareToken(db: Db, datasetId: string): Promise<string | null> {
  const { data, error } = await db.from("dataset_shares").select("token").eq("dataset_id", datasetId).maybeSingle();
  if (error) throw new Error(`share lookup failed: ${error.message}`);
  return data?.token ?? null;
}

/** Turn sharing on. Idempotent: an existing link is kept, so switching it on twice never changes the address. */
export async function enableShare(db: Db, ownerId: string, datasetId: string): Promise<string> {
  const existing = await getShareToken(db, datasetId);
  if (existing) return existing;
  const token = newShareToken();
  const { error } = await db.from("dataset_shares").insert({ dataset_id: datasetId, owner_id: ownerId, token });
  if (error) {
    // Two requests raced and the other one won: use its link.
    const winner = await getShareToken(db, datasetId);
    if (winner) return winner;
    throw new Error(`share create failed: ${error.message}`);
  }
  return token;
}

/** Turn sharing off. The old address stops working for good; sharing again makes a new one. */
export async function disableShare(db: Db, datasetId: string): Promise<void> {
  const { error } = await db.from("dataset_shares").delete().eq("dataset_id", datasetId);
  if (error) throw new Error(`share remove failed: ${error.message}`);
}

/* ------------------------- What a visitor may read ------------------------- */

export type { SharedRow, SharedSheet };

/** A client that is always the anonymous role: no cookies, no session, so a visitor and a signed-in user see the same. */
function anonymous() {
  return createClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function toColumns(value: unknown): Column[] {
  return Array.isArray(value) ? (value as Column[]).filter((c) => c && typeof c.key === "string" && typeof c.label === "string") : [];
}

export async function loadSharedSheet(token: string): Promise<SharedSheet | null> {
  if (!isShareToken(token)) return null;
  const { data, error } = await anonymous().rpc("shared_dataset", { p_token: token });
  if (error) throw new Error(`shared sheet failed: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return null;
  return { name: String(row.name), columns: toColumns(row.columns), rowCount: Number(row.row_count) || 0, updatedAt: String(row.updated_at) };
}

export async function loadSharedRows(token: string, offset: number, limit: number): Promise<SharedRow[]> {
  if (!isShareToken(token)) return [];
  const { data, error } = await anonymous().rpc("shared_dataset_rows", { p_token: token, p_offset: offset, p_limit: limit });
  if (error) throw new Error(`shared rows failed: ${error.message}`);
  const rows = Array.isArray(data) ? (data as { position: number; data: Record<string, CellValue> }[]) : [];
  return rows.map((r) => ({ position: r.position, data: r.data ?? {} }));
}
