import { describe, expect, it } from "vitest";
import type { Column, DataRow } from "@/lib/data/types";
import { runAlertChecks, type AlertCheckDeps, type AlertJob, type AlertRecord } from "./alert-check";
import { buildAlertEmail } from "./alert-email";

const columns: Column[] = [{ key: "status", label: "Status", type: "text" }];
const rows = (unpaid: number): DataRow[] =>
  Array.from({ length: unpaid }, (_, i) => ({ id: String(i), position: i, updatedAt: "", data: { status: "Unpaid" } }));

function job(over: Partial<AlertJob> = {}): AlertJob {
  return {
    id: "a1",
    ownerId: "u1",
    datasetId: "d1",
    datasetName: "Invoices",
    datasetSlug: "invoices",
    columns,
    rowCount: 5,
    name: "Unpaid invoices",
    plan: { filters: [], match: "all", aggregate: { fn: "count" } },
    op: "gt",
    threshold: 3,
    notifyEmail: true,
    triggered: false,
    ...over,
  };
}

function setup(jobs: AlertJob[], sheetRows: DataRow[], opts: { canEmail?: boolean; sendOk?: boolean; email?: string | null } = {}) {
  const sent: string[] = [];
  const recorded: Record<string, AlertRecord> = {};
  let loads = 0;
  const deps: AlertCheckDeps = {
    now: () => new Date("2026-12-20T06:00:00Z"),
    appUrl: "https://app.example",
    canEmail: opts.canEmail ?? true,
    listActive: async () => jobs,
    loadRows: async () => {
      loads += 1;
      return sheetRows;
    },
    getEmail: async () => (opts.email === undefined ? "owner@example.com" : opts.email),
    send: async (message) => {
      sent.push(message.subject);
      return opts.sendOk === false ? { ok: false, error: "no" } : { ok: true, id: "m1" };
    },
    record: async (id, state) => {
      recorded[id] = state;
    },
  };
  return { deps, sent, recorded, loads: () => loads };
}

describe("runAlertChecks", () => {
  it("emails once when an alert trips and records it", async () => {
    const t = setup([job()], rows(5));
    const summary = await runAlertChecks(t.deps);
    expect(summary).toEqual({ checked: 1, tripped: 1, emailed: 1, failed: 0 });
    expect(t.sent).toHaveLength(1);
    expect(t.recorded.a1).toMatchObject({ triggered: true, lastValue: 5, notifiedAtIso: "2026-12-20T06:00:00.000Z" });
  });

  it("does not email again while it stays tripped", async () => {
    const t = setup([job({ triggered: true })], rows(5));
    const summary = await runAlertChecks(t.deps);
    expect(summary.emailed).toBe(0);
    expect(t.sent).toHaveLength(0);
    expect(t.recorded.a1.triggered).toBe(true);
  });

  it("clears when the number drops back, so it can trip again later", async () => {
    const t = setup([job({ triggered: true })], rows(2));
    await runAlertChecks(t.deps);
    expect(t.recorded.a1.triggered).toBe(false);
  });

  it("does not email when the owner turned email off, but still records it", async () => {
    const t = setup([job({ notifyEmail: false })], rows(5));
    await runAlertChecks(t.deps);
    expect(t.sent).toHaveLength(0);
    expect(t.recorded.a1.triggered).toBe(true);
  });

  it("records without emailing when no email service is set up", async () => {
    const t = setup([job()], rows(5), { canEmail: false });
    const summary = await runAlertChecks(t.deps);
    expect(summary.failed).toBe(0);
    expect(t.recorded.a1.triggered).toBe(true);
  });

  it("tries again tomorrow when the email could not be delivered", async () => {
    const t = setup([job()], rows(5), { sendOk: false });
    const summary = await runAlertChecks(t.deps);
    expect(summary.failed).toBe(1);
    expect(t.recorded.a1.triggered).toBe(false);
  });

  it("reads the rows of a sheet once for all its alerts", async () => {
    const t = setup([job(), job({ id: "a2", threshold: 100 })], rows(5));
    await runAlertChecks(t.deps);
    expect(t.loads()).toBe(1);
    expect(t.recorded.a2.triggered).toBe(false);
  });

  it("never trips on a plan whose column is gone", async () => {
    const gone = job({ plan: { filters: [], match: "all", aggregate: { fn: "sum", column: "missing" } }, op: "lt", threshold: 10 });
    const t = setup([gone], rows(5));
    await runAlertChecks(t.deps);
    expect(t.recorded.a1).toMatchObject({ triggered: false, lastValue: null });
  });
});

describe("buildAlertEmail", () => {
  it("states the alert, the number and a link, and escapes names", () => {
    const mail = buildAlertEmail({ appUrl: "https://app.example", datasetName: "A <b>sheet</b>", datasetSlug: "a-sheet", alertName: "Unpaid", value: 1234.5, op: "gt", threshold: 1000 });
    expect(mail.subject).toBe("Alert: Unpaid is above 1,000");
    expect(mail.text).toContain("1,234.5");
    expect(mail.text).toContain("https://app.example/dashboard/data/a-sheet");
    expect(mail.html).not.toContain("<b>sheet</b>");
    expect(mail.html).toContain("&lt;b&gt;sheet&lt;/b&gt;");
  });
});
