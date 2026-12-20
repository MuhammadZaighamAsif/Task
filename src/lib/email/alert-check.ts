/**
 * The daily alert check, with every outside effect injected so the rules can be tested with fakes.
 * `alert-check-deps.ts` wires the real database and Resend client.
 *
 * Rule: an alert emails once when it trips, and again only after it has cleared and tripped anew.
 */
import { evaluateAlert, isTriggered, type AlertOp } from "@/lib/data/alerts";
import type { Column, DataRow } from "@/lib/data/types";
import { buildAlertEmail } from "./alert-email";
import type { EmailMessage, SendResult } from "./resend";

/** Alerts looked at per run, to stay inside the function's time limit. */
export const MAX_ALERTS_PER_RUN = 300;
/** Rows read per spreadsheet. */
export const MAX_ROWS_PER_ALERT_SHEET = 50_000;

export type AlertJob = {
  id: string;
  ownerId: string;
  datasetId: string;
  datasetName: string;
  datasetSlug: string;
  columns: Column[];
  rowCount: number;
  name: string;
  plan: unknown;
  op: AlertOp;
  threshold: number;
  notifyEmail: boolean;
  /** What the last check decided. */
  triggered: boolean;
};

export type AlertRecord = { triggered: boolean; lastValue: number | null; checkedAtIso: string; notifiedAtIso?: string };

export type AlertCheckDeps = {
  now: () => Date;
  appUrl: string;
  /** False when no email service is set up: alerts are still checked and recorded, just not emailed. */
  canEmail: boolean;
  listActive: (limit: number) => Promise<AlertJob[]>;
  loadRows: (datasetId: string, rowCount: number) => Promise<DataRow[]>;
  getEmail: (userId: string) => Promise<string | null>;
  send: (message: EmailMessage) => Promise<SendResult>;
  record: (alertId: string, state: AlertRecord) => Promise<void>;
};

export type AlertCheckSummary = { checked: number; tripped: number; emailed: number; failed: number };

export async function runAlertChecks(deps: AlertCheckDeps): Promise<AlertCheckSummary> {
  const jobs = await deps.listActive(MAX_ALERTS_PER_RUN);
  const summary: AlertCheckSummary = { checked: 0, tripped: 0, emailed: 0, failed: 0 };

  // One read of the rows serves every alert of a sheet.
  const byDataset = new Map<string, AlertJob[]>();
  for (const job of jobs) byDataset.set(job.datasetId, [...(byDataset.get(job.datasetId) ?? []), job]);

  for (const group of byDataset.values()) {
    let rows: DataRow[];
    try {
      rows = await deps.loadRows(group[0].datasetId, Math.min(group[0].rowCount, MAX_ROWS_PER_ALERT_SHEET));
    } catch {
      summary.failed += group.length;
      continue;
    }

    for (const job of group) {
      try {
        const value = evaluateAlert(rows, job.columns, job.plan);
        const now = isTriggered(value, job.op, job.threshold);
        const checkedAtIso = deps.now().toISOString();
        summary.checked += 1;

        const newlyTripped = now && !job.triggered;
        if (newlyTripped) summary.tripped += 1;

        if (newlyTripped && job.notifyEmail && deps.canEmail && value !== null) {
          const to = await deps.getEmail(job.ownerId);
          if (to) {
            const mail = buildAlertEmail({
              appUrl: deps.appUrl,
              datasetName: job.datasetName,
              datasetSlug: job.datasetSlug,
              alertName: job.name,
              value,
              op: job.op,
              threshold: job.threshold,
            });
            const sent = await deps.send({ to, ...mail });
            if (sent.ok) {
              summary.emailed += 1;
              await deps.record(job.id, { triggered: true, lastValue: value, checkedAtIso, notifiedAtIso: checkedAtIso });
            } else {
              // Not delivered: leave it untripped so tomorrow's check tries again.
              summary.failed += 1;
              await deps.record(job.id, { triggered: false, lastValue: value, checkedAtIso });
            }
            continue;
          }
        }
        await deps.record(job.id, { triggered: now, lastValue: value, checkedAtIso });
      } catch {
        summary.failed += 1;
      }
    }
  }
  return summary;
}
