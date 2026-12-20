import "server-only";

import type { AlertOp } from "@/lib/data/alerts";
import { loadAllRows, parseColumns } from "@/lib/data/store";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { AlertCheckDeps, AlertJob } from "./alert-check";
import { sendEmail, type EmailConfig } from "./resend";

type AdminClient = ReturnType<typeof createAdminClient>;

type JobRow = {
  id: string;
  owner_id: string;
  dataset_id: string;
  name: string;
  plan: unknown;
  op: AlertOp;
  threshold: number;
  notify_email: boolean;
  triggered: boolean;
  datasets: { name: string; slug: string; columns: unknown; row_count: number } | { name: string; slug: string; columns: unknown; row_count: number }[] | null;
};

/** The real effects for the daily alert check. Uses the service-role client, so every read is scoped by the alert's own sheet. */
export function createAlertCheckDeps(admin: AdminClient, email: EmailConfig | null, appUrl: string): AlertCheckDeps {
  return {
    now: () => new Date(),
    appUrl,
    canEmail: email !== null,

    async listActive(limit): Promise<AlertJob[]> {
      const { data, error } = await admin
        .from("sheet_alerts")
        .select("id, owner_id, dataset_id, name, plan, op, threshold, notify_email, triggered, datasets(name, slug, columns, row_count)")
        .eq("active", true)
        .order("last_checked_at", { ascending: true, nullsFirst: true })
        .limit(limit)
        .returns<JobRow[]>();
      if (error) throw new Error(`Could not list alerts: ${error.message}`);
      const jobs: AlertJob[] = [];
      for (const row of data ?? []) {
        const sheet = Array.isArray(row.datasets) ? row.datasets[0] : row.datasets;
        if (!sheet) continue;
        jobs.push({
          id: row.id,
          ownerId: row.owner_id,
          datasetId: row.dataset_id,
          datasetName: sheet.name,
          datasetSlug: sheet.slug,
          columns: parseColumns(sheet.columns),
          rowCount: sheet.row_count,
          name: row.name,
          plan: row.plan,
          op: row.op,
          threshold: row.threshold,
          notifyEmail: row.notify_email,
          triggered: row.triggered,
        });
      }
      return jobs;
    },

    loadRows: (datasetId, rowCount) => loadAllRows(admin, datasetId, rowCount),

    async getEmail(userId) {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) return null;
      return data.user?.email ?? null;
    },

    async send(message) {
      if (!email) return { ok: false, error: "Email is not configured." };
      return sendEmail(email, message);
    },

    async record(alertId, state) {
      const { error } = await admin
        .from("sheet_alerts")
        .update({
          triggered: state.triggered,
          last_value: state.lastValue,
          last_checked_at: state.checkedAtIso,
          ...(state.notifiedAtIso ? { last_notified_at: state.notifiedAtIso } : {}),
        })
        .eq("id", alertId);
      if (error) throw new Error(error.message);
    },
  };
}
