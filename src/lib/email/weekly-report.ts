/**
 * The weekly report job, with every outside effect injected so the selection
 * and sending rules can be tested with fakes. `weekly-report-deps.ts` wires the
 * real database, health check and Resend client.
 */
import { buildWeeklyDigest, settingsUrl, type DigestDataset } from "./weekly-digest";
import type { EmailMessage, SendResult } from "./resend";

/** Skip anyone emailed within this many days (the cron runs weekly; the slack absorbs jitter). */
export const MIN_DAYS_BETWEEN_REPORTS = 6;
/** Users handled per invocation, to stay inside the function's time limit. */
export const MAX_USERS_PER_RUN = 50;
export const MAX_DATASETS_PER_USER = 5;
/** Issues listed per spreadsheet in the email. */
export const TOP_ISSUES_FOR_DIGEST = 3;
/** Rows read per spreadsheet for the check. */
export const MAX_ROWS_PER_DATASET = 20_000;

export type ReportCandidate = {
  id: string;
  displayName: string | null;
  plan: string;
  weeklyReport: boolean;
  lastReportSentAt: string | null;
};

/** The cutoff before which a previous report no longer blocks a new one. */
export function reportCutoff(now: Date): Date {
  return new Date(now.getTime() - MIN_DAYS_BETWEEN_REPORTS * 24 * 60 * 60 * 1000);
}

/** Opted in, on Pro, and not emailed in the last 6 days. The query asks for this too; this keeps the rule in one tested place. */
export function isDueForReport(candidate: ReportCandidate, now: Date): boolean {
  if (candidate.plan !== "pro" || !candidate.weeklyReport) return false;
  if (!candidate.lastReportSentAt) return true;
  const last = Date.parse(candidate.lastReportSentAt);
  return Number.isNaN(last) || last <= reportCutoff(now).getTime();
}

export function selectEligible(candidates: readonly ReportCandidate[], now: Date, limit = MAX_USERS_PER_RUN): ReportCandidate[] {
  return candidates.filter((c) => isDueForReport(c, now)).slice(0, limit);
}

export type WeeklyReportDeps = {
  now: () => Date;
  appUrl: string;
  /** Pro users who opted in and were not emailed since `cutoffIso`. */
  listCandidates: (cutoffIso: string, limit: number) => Promise<ReportCandidate[]>;
  /** The user's newest spreadsheets, each already health-checked. */
  loadDatasets: (userId: string) => Promise<DigestDataset[]>;
  getEmail: (userId: string) => Promise<string | null>;
  send: (message: EmailMessage) => Promise<SendResult>;
  markSent: (userId: string, sentAtIso: string) => Promise<void>;
};

export type WeeklyReportSummary = {
  considered: number;
  sent: number;
  /** No spreadsheets or no email address: nothing to send. */
  skipped: number;
  failed: number;
};

/** Send the report to everyone who is due. One user's failure never stops the others. */
export async function runWeeklyReports(deps: WeeklyReportDeps): Promise<WeeklyReportSummary> {
  const now = deps.now();
  const candidates = selectEligible(await deps.listCandidates(reportCutoff(now).toISOString(), MAX_USERS_PER_RUN), now);
  const summary: WeeklyReportSummary = { considered: candidates.length, sent: 0, skipped: 0, failed: 0 };

  for (const candidate of candidates) {
    try {
      const [email, datasets] = await Promise.all([deps.getEmail(candidate.id), deps.loadDatasets(candidate.id)]);
      if (!email || datasets.length === 0) {
        summary.skipped += 1;
        continue;
      }
      const digest = buildWeeklyDigest({ appUrl: deps.appUrl, displayName: candidate.displayName, datasets });
      const result = await deps.send({
        to: email,
        subject: digest.subject,
        html: digest.html,
        text: digest.text,
        headers: { "List-Unsubscribe": `<${settingsUrl(deps.appUrl)}>` },
      });
      if (!result.ok) {
        summary.failed += 1;
        continue;
      }
      summary.sent += 1;
      // The email is out: a failed stamp only risks one early repeat, so it must not count as a failure.
      await deps.markSent(candidate.id, now.toISOString()).catch(() => console.error("[weekly-report] could not record the send"));
    } catch {
      summary.failed += 1;
    }
  }
  return summary;
}
