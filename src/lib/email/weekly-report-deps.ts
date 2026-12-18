import "server-only";

import { runHealthCheck } from "@/lib/data/health";
import { loadAllRows, parseColumns } from "@/lib/data/store";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, type EmailConfig } from "./resend";
import type { DigestDataset } from "./weekly-digest";
import {
  MAX_DATASETS_PER_USER,
  MAX_ROWS_PER_DATASET,
  TOP_ISSUES_FOR_DIGEST,
  type ReportCandidate,
  type WeeklyReportDeps,
} from "./weekly-report";

type AdminClient = ReturnType<typeof createAdminClient>;

type ProfileRow = {
  id: string;
  display_name: string | null;
  plan: string;
  weekly_report: boolean | null;
  last_report_sent_at: string | null;
};

type DatasetRow = { id: string; slug: string; name: string; columns: unknown; row_count: number };

/**
 * The real effects for the weekly report. Uses the service-role client, so every
 * query is scoped to one user id here: nothing is read for anyone who has not opted in.
 */
export function createWeeklyReportDeps(admin: AdminClient, email: EmailConfig, appUrl: string): WeeklyReportDeps {
  return {
    now: () => new Date(),
    appUrl,

    async listCandidates(cutoffIso, limit): Promise<ReportCandidate[]> {
      const { data, error } = await admin
        .from("profiles")
        .select("id, display_name, plan, weekly_report, last_report_sent_at")
        .eq("plan", "pro")
        .eq("weekly_report", true)
        .or(`last_report_sent_at.is.null,last_report_sent_at.lte.${cutoffIso}`)
        .order("last_report_sent_at", { ascending: true, nullsFirst: true })
        .limit(limit)
        .returns<ProfileRow[]>();
      if (error) throw new Error(`Could not list report recipients: ${error.message}`);
      return (data ?? []).map((row) => ({
        id: row.id,
        displayName: row.display_name,
        plan: row.plan,
        weeklyReport: row.weekly_report === true,
        lastReportSentAt: row.last_report_sent_at,
      }));
    },

    async loadDatasets(userId): Promise<DigestDataset[]> {
      const { data, error } = await admin
        .from("datasets")
        .select("id, slug, name, columns, row_count")
        .eq("owner_id", userId)
        .order("created_at", { ascending: false })
        .limit(MAX_DATASETS_PER_USER)
        .returns<DatasetRow[]>();
      if (error) throw new Error(`Could not list spreadsheets: ${error.message}`);

      const out: DigestDataset[] = [];
      for (const row of data ?? []) {
        const allRows = await loadAllRows(admin, row.id, Math.min(row.row_count, MAX_ROWS_PER_DATASET));
        const rows = allRows.slice(0, MAX_ROWS_PER_DATASET);
        const report = runHealthCheck({ datasetId: row.id, columns: parseColumns(row.columns), rows });
        out.push({
          name: row.name,
          slug: row.slug,
          rowCount: row.row_count,
          score: report.score,
          issueCount: report.issues.length,
          topIssues: report.issues
            .slice(0, TOP_ISSUES_FOR_DIGEST)
            .map((i) => ({ severity: i.severity, message: i.message, rows: i.rowIds.length })),
          capped: allRows.length > MAX_ROWS_PER_DATASET,
        });
      }
      return out;
    },

    async getEmail(userId) {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) return null;
      return data.user?.email ?? null;
    },

    send: (message) => sendEmail(email, message),

    async markSent(userId, sentAtIso) {
      const { error } = await admin.from("profiles").update({ last_report_sent_at: sentAtIso }).eq("id", userId);
      if (error) throw new Error(error.message);
    },
  };
}
