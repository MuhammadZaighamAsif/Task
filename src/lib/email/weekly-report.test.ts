import { describe, expect, it, vi } from "vitest";
import {
  isDueForReport,
  MAX_USERS_PER_RUN,
  reportCutoff,
  runWeeklyReports,
  selectEligible,
  type ReportCandidate,
  type WeeklyReportDeps,
} from "./weekly-report";
import type { DigestDataset } from "./weekly-digest";

const now = new Date("2026-12-21T08:00:00Z"); // a Monday
const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString();

const user = (over: Partial<ReportCandidate> = {}): ReportCandidate => ({
  id: "u1",
  displayName: "Sana",
  plan: "pro",
  weeklyReport: true,
  lastReportSentAt: null,
  ...over,
});

const dataset: DigestDataset = { name: "Orders", slug: "orders", rowCount: 10, score: 90, issueCount: 1, capped: false, topIssues: [] };

describe("isDueForReport", () => {
  it("is due for an opted-in Pro user who was never emailed", () => {
    expect(isDueForReport(user(), now)).toBe(true);
  });

  it("is due once the last report is 6 or more days old", () => {
    expect(isDueForReport(user({ lastReportSentAt: ago(6) }), now)).toBe(true);
    expect(isDueForReport(user({ lastReportSentAt: ago(7) }), now)).toBe(true);
    expect(isDueForReport(user({ lastReportSentAt: ago(5.9) }), now)).toBe(false);
  });

  it("never includes Free users or people who did not opt in", () => {
    expect(isDueForReport(user({ plan: "free" }), now)).toBe(false);
    expect(isDueForReport(user({ weeklyReport: false }), now)).toBe(false);
  });

  it("cuts off 6 days back", () => {
    expect(reportCutoff(now).toISOString()).toBe(ago(6));
  });
});

describe("selectEligible", () => {
  it("filters and caps the batch", () => {
    const many = Array.from({ length: MAX_USERS_PER_RUN + 10 }, (_, i) => user({ id: `u${i}` }));
    expect(selectEligible([...many, user({ id: "free", plan: "free" })], now)).toHaveLength(MAX_USERS_PER_RUN);
    expect(selectEligible([user({ id: "recent", lastReportSentAt: ago(1) })], now)).toEqual([]);
  });
});

function fakeDeps(over: Partial<WeeklyReportDeps> = {}, candidates: ReportCandidate[] = [user()]) {
  const send = vi.fn(async () => ({ ok: true as const, id: "e1" }));
  const markSent = vi.fn(async () => undefined);
  const deps: WeeklyReportDeps = {
    now: () => now,
    appUrl: "https://app.example.com",
    listCandidates: vi.fn(async () => candidates),
    loadDatasets: vi.fn(async () => [dataset]),
    getEmail: vi.fn(async (id: string) => `${id}@example.com`),
    send,
    markSent,
    ...over,
  };
  return { deps, send, markSent };
}

describe("runWeeklyReports", () => {
  it("emails each due user and stamps the send", async () => {
    const { deps, send, markSent } = fakeDeps();
    const summary = await runWeeklyReports(deps);
    expect(summary).toEqual({ considered: 1, sent: 1, skipped: 0, failed: 0 });
    expect(send).toHaveBeenCalledOnce();
    const message = send.mock.calls[0] as unknown as [{ to: string; subject: string; headers: Record<string, string> }];
    expect(message[0].to).toBe("u1@example.com");
    expect(message[0].headers["List-Unsubscribe"]).toBe("<https://app.example.com/dashboard/settings#weekly-report>");
    expect(markSent).toHaveBeenCalledWith("u1", now.toISOString());
  });

  it("asks the database only for people past the 6-day cutoff, and re-checks the rule itself", async () => {
    const listCandidates = vi.fn(async () => [user({ id: "ok" }), user({ id: "recent", lastReportSentAt: ago(2) }), user({ id: "free", plan: "free" })]);
    const { deps, send } = fakeDeps({ listCandidates });
    const summary = await runWeeklyReports(deps);
    expect(listCandidates).toHaveBeenCalledWith(ago(6), MAX_USERS_PER_RUN);
    expect(summary.considered).toBe(1);
    expect(send).toHaveBeenCalledOnce();
  });

  it("sends nothing and does not stamp when there is no spreadsheet or no email address", async () => {
    const noData = fakeDeps({ loadDatasets: vi.fn(async () => []) });
    expect(await runWeeklyReports(noData.deps)).toMatchObject({ sent: 0, skipped: 1 });
    expect(noData.send).not.toHaveBeenCalled();
    expect(noData.markSent).not.toHaveBeenCalled();

    const noEmail = fakeDeps({ getEmail: vi.fn(async () => null) });
    expect(await runWeeklyReports(noEmail.deps)).toMatchObject({ sent: 0, skipped: 1 });
  });

  it("does not stamp a failed send, so the user is retried next run", async () => {
    const { deps, markSent } = fakeDeps({ send: vi.fn(async () => ({ ok: false as const, error: "no" })) });
    expect(await runWeeklyReports(deps)).toMatchObject({ sent: 0, failed: 1 });
    expect(markSent).not.toHaveBeenCalled();
  });

  it("keeps going after one user's failure", async () => {
    const loadDatasets = vi.fn(async (id: string) => {
      if (id === "bad") throw new Error("db down");
      return [dataset];
    });
    const { deps, send } = fakeDeps({ loadDatasets }, [user({ id: "bad" }), user({ id: "good" })]);
    expect(await runWeeklyReports(deps)).toEqual({ considered: 2, sent: 1, skipped: 0, failed: 1 });
    expect(send).toHaveBeenCalledOnce();
  });

  it("still counts the email as sent when stamping fails", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps } = fakeDeps({ markSent: vi.fn(async () => Promise.reject(new Error("x"))) });
    expect(await runWeeklyReports(deps)).toMatchObject({ sent: 1, failed: 0 });
    errors.mockRestore();
  });
});
