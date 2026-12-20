import "server-only";

import type { AlertOp } from "./alerts";
import type { Db } from "./store";
import type { QueryPlan } from "./types";

export type AlertRecord = {
  id: string;
  name: string;
  plan: QueryPlan;
  op: AlertOp;
  threshold: number;
  active: boolean;
  notifyEmail: boolean;
};

type AlertRow = { id: string; name: string; plan: QueryPlan; op: AlertOp; threshold: number; active: boolean; notify_email: boolean };

const COLUMNS = "id, name, plan, op, threshold, active, notify_email";

function toRecord(row: AlertRow): AlertRecord {
  return { id: row.id, name: row.name, plan: row.plan, op: row.op, threshold: row.threshold, active: row.active, notifyEmail: row.notify_email };
}

/** The alerts of one spreadsheet, oldest first. RLS limits this to the caller's own sheets. */
export async function listAlerts(db: Db, datasetId: string): Promise<AlertRecord[]> {
  const { data, error } = await db.from("sheet_alerts").select(COLUMNS).eq("dataset_id", datasetId).order("created_at", { ascending: true });
  if (error) throw new Error(`alerts list failed: ${error.message}`);
  return ((data ?? []) as AlertRow[]).map(toRecord);
}

export async function addAlert(
  db: Db,
  input: { ownerId: string; datasetId: string; name: string; plan: QueryPlan; op: AlertOp; threshold: number; notifyEmail: boolean },
): Promise<AlertRecord> {
  const { data, error } = await db
    .from("sheet_alerts")
    .insert({
      dataset_id: input.datasetId,
      owner_id: input.ownerId,
      name: input.name,
      plan: input.plan,
      op: input.op,
      threshold: input.threshold,
      notify_email: input.notifyEmail,
    })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(`alert create failed: ${error.message}`);
  return toRecord(data as AlertRow);
}

export async function changeAlert(db: Db, datasetId: string, alertId: string, patch: { active?: boolean; notifyEmail?: boolean }): Promise<void> {
  const update: Record<string, boolean> = {};
  if (patch.active !== undefined) update.active = patch.active;
  if (patch.notifyEmail !== undefined) update.notify_email = patch.notifyEmail;
  if (Object.keys(update).length === 0) return;
  const { error } = await db.from("sheet_alerts").update(update).eq("dataset_id", datasetId).eq("id", alertId);
  if (error) throw new Error(`alert update failed: ${error.message}`);
}

export async function removeAlert(db: Db, datasetId: string, alertId: string): Promise<void> {
  const { error } = await db.from("sheet_alerts").delete().eq("dataset_id", datasetId).eq("id", alertId);
  if (error) throw new Error(`alert remove failed: ${error.message}`);
}
