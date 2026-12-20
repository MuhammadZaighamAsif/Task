import { describe, expect, it } from "vitest";
import {
  buildOverview,
  buildUserSummaries,
  countByStatus,
  csvCell,
  filterUsers,
  lastDates,
  mainCurrency,
  monthlyAmount,
  monthlyRecurringRevenue,
  paginate,
  revenueSince,
  signupSeries,
  usageSeries,
  usersToCsv,
  type Snapshot,
} from "./metrics";

const NOW = new Date("2026-12-20T12:00:00Z");

const user = (id: string, createdAt: string, extra: Partial<Snapshot["users"][number]> = {}) => ({
  id,
  email: `${id}@example.com`,
  createdAt,
  lastSignInAt: null,
  confirmed: true,
  isGuest: false,
  ...extra,
});
const profile = (id: string, extra: Partial<Snapshot["profiles"][number]> = {}) => ({
  id,
  displayName: null,
  plan: "free" as const,
  stripeCustomerId: null,
  planRenewsAt: null,
  trialUsedAt: null,
  weeklyReport: false,
  ...extra,
});

const snapshot: Snapshot = {
  users: [
    user("ada", "2026-12-20T08:00:00Z"),
    user("bob", "2026-12-16T08:00:00Z"),
    user("cy", "2026-11-25T08:00:00Z"),
    user("old", "2026-01-01T08:00:00Z"),
    user("guest1", "2026-12-20T09:00:00Z", { isGuest: true, email: null }),
  ],
  profiles: [
    profile("ada", { plan: "pro", stripeCustomerId: "cus_1", trialUsedAt: "2026-12-20T08:05:00Z", weeklyReport: true, displayName: "Ada L" }),
    profile("bob"),
    profile("cy", { trialUsedAt: "2026-11-25T09:00:00Z" }),
    profile("old"),
    profile("guest1"),
  ],
  usage: [
    { userId: "ada", kind: "npc_message", day: "2026-12-20", count: 5 },
    { userId: "ada", kind: "generation", day: "2026-12-20", count: 1 },
    { userId: "bob", kind: "npc_message", day: "2026-12-17", count: 3 },
    { userId: "old", kind: "regeneration", day: "2026-12-01", count: 2 },
    { userId: "guest1", kind: "npc_message", day: "2026-12-20", count: 9 },
  ],
  datasets: [
    { id: "d1", ownerId: "ada", name: "Invoices", sourceFilename: "inv.xlsx", rowCount: 120, createdAt: "2026-12-20T08:10:00Z" },
    { id: "d2", ownerId: "ada", name: "Clients", sourceFilename: null, rowCount: 30, createdAt: "2026-12-20T08:20:00Z" },
    { id: "d3", ownerId: "guest1", name: "Guest sheet", sourceFilename: null, rowCount: 500, createdAt: "2026-12-20T09:10:00Z" },
  ],
  truncated: false,
};

describe("buildOverview", () => {
  const stats = buildOverview(snapshot, NOW);

  it("counts real accounts and keeps guests apart", () => {
    expect(stats.totalUsers).toBe(4);
    expect(stats.guests).toBe(1);
  });
  it("counts sign-ups in the last day, 7 days and 30 days", () => {
    expect(stats.newToday).toBe(1);
    expect(stats.new7d).toBe(2);
    expect(stats.new30d).toBe(3);
  });
  it("splits plans, share and trials", () => {
    expect(stats.proUsers).toBe(1);
    expect(stats.freeUsers).toBe(3);
    expect(stats.proShare).toBe(25);
    expect(stats.trialsStarted).toBe(2);
  });
  it("counts active people and today's actions without guests' activity", () => {
    expect(stats.activeToday).toBe(1);
    expect(stats.active7d).toBe(2);
    expect(stats.messagesToday).toBe(14); // guest's 9 are included in action totals, not in active people
    expect(stats.healthChecksToday).toBe(1);
    expect(stats.importsToday).toBe(0);
  });
  it("counts spreadsheets and rows of real accounts only", () => {
    expect(stats.spreadsheets).toBe(2);
    expect(stats.rowsStored).toBe(150);
    expect(stats.weeklyReportOptIns).toBe(1);
  });
  it("handles no users at all", () => {
    expect(buildOverview({ users: [], profiles: [], usage: [], datasets: [], truncated: false }, NOW).proShare).toBe(0);
  });
});

describe("series", () => {
  it("lists the last N UTC days oldest first", () => {
    expect(lastDates(NOW, 3)).toEqual(["2026-12-18", "2026-12-19", "2026-12-20"]);
  });
  it("counts real sign-ups per day, zero-filled", () => {
    expect(signupSeries(snapshot.users, NOW, 5)).toEqual([
      { date: "2026-12-16", value: 1 },
      { date: "2026-12-17", value: 0 },
      { date: "2026-12-18", value: 0 },
      { date: "2026-12-19", value: 0 },
      { date: "2026-12-20", value: 1 },
    ]);
  });
  it("sums metered actions per day, optionally for one kind", () => {
    expect(usageSeries(snapshot.usage, NOW, 2).map((p) => p.value)).toEqual([0, 15]);
    expect(usageSeries(snapshot.usage, NOW, 2, "generation").map((p) => p.value)).toEqual([0, 1]);
  });
});

describe("user summaries, filter and pages", () => {
  const users = buildUserSummaries(snapshot, NOW);

  it("lists real accounts newest first with their totals", () => {
    expect(users.map((u) => u.id)).toEqual(["ada", "bob", "cy", "old"]);
    const ada = users[0];
    expect(ada).toMatchObject({ plan: "pro", name: "Ada L", spreadsheets: 2, rows: 150, actions7d: 6, lastActiveDay: "2026-12-20", trialUsed: true });
    expect(users[3]).toMatchObject({ actions7d: 0, lastActiveDay: "2026-12-01" });
  });
  it("filters by text and plan", () => {
    expect(filterUsers(users, { query: "ADA" }).map((u) => u.id)).toEqual(["ada"]);
    expect(filterUsers(users, { query: "ada l" }).map((u) => u.id)).toEqual(["ada"]);
    expect(filterUsers(users, { plan: "pro" }).map((u) => u.id)).toEqual(["ada"]);
    expect(filterUsers(users, { plan: "free", query: "b" }).map((u) => u.id)).toEqual(["bob"]);
    expect(filterUsers(users, { plan: "all" })).toHaveLength(4);
  });
  it("paginates and clamps the page", () => {
    expect(paginate([1, 2, 3, 4, 5], 2, 2)).toEqual({ items: [3, 4], page: 2, pages: 3, total: 5 });
    expect(paginate([1, 2, 3], 99, 2).page).toBe(2);
    expect(paginate([], 0, 10)).toEqual({ items: [], page: 1, pages: 1, total: 0 });
  });
});

describe("csv", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("x\ny")).toBe('"x\ny"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(true)).toBe("true");
  });
  it("defuses spreadsheet formulas", () => {
    for (const bad of ["=SUM(A1)", "+1", "-1", "@cmd"]) expect(csvCell(bad).startsWith("'")).toBe(true);
    expect(csvCell("-5")).toBe("'-5");
  });
  it("writes a header and one line per user", () => {
    const lines = usersToCsv(buildUserSummaries(snapshot, NOW)).split("\r\n");
    expect(lines).toHaveLength(5);
    expect(lines[0].startsWith("email,name,plan")).toBe(true);
    expect(lines[1]).toContain("ada@example.com,Ada L,pro");
  });
});

describe("payments maths", () => {
  const monthly = { periodAmount: 800, interval: "month" as const, intervalCount: 1 };
  const yearly = { periodAmount: 6400, interval: "year" as const, intervalCount: 1 };

  it("spreads a price over a month", () => {
    expect(monthlyAmount(monthly)).toBe(800);
    expect(monthlyAmount(yearly)).toBeCloseTo(533.33, 2);
    expect(monthlyAmount({ periodAmount: 1200, interval: "month", intervalCount: 3 })).toBe(400);
    expect(monthlyAmount({ periodAmount: 100, interval: "week", intervalCount: 1 })).toBeCloseTo(433.33, 2);
  });

  it("adds up recurring revenue from paying subscriptions only, per currency", () => {
    const base = { currency: "usd", cancelAtPeriodEnd: false };
    const subs = [
      { id: "1", status: "active", ...monthly, ...base },
      { id: "2", status: "active", ...yearly, ...base },
      { id: "3", status: "past_due", ...monthly, ...base },
      { id: "4", status: "trialing", ...monthly, ...base },
      { id: "5", status: "canceled", ...monthly, ...base },
      { id: "6", status: "active", ...monthly, currency: "eur", cancelAtPeriodEnd: false },
    ];
    expect(monthlyRecurringRevenue(subs)).toEqual({ usd: 2133, eur: 800 });
  });

  it("totals money collected since a date, net of refunds, and counts failures", () => {
    const since = 1_000;
    const charges = [
      { id: "a", created: 2_000, amount: 800, amountRefunded: 0, currency: "usd", status: "succeeded" },
      { id: "b", created: 2_100, amount: 6400, amountRefunded: 6400, currency: "usd", status: "succeeded" },
      { id: "c", created: 2_200, amount: 800, amountRefunded: 0, currency: "usd", status: "failed" },
      { id: "d", created: 500, amount: 9999, amountRefunded: 0, currency: "usd", status: "succeeded" },
    ];
    expect(revenueSince(charges, since)).toEqual({ usd: { gross: 7200, refunded: 6400, net: 800, payments: 2, failed: 1 } });
  });

  it("picks the busiest currency and counts statuses", () => {
    expect(mainCurrency({ eur: 1 }, { usd: 1, eur: 2 })).toBe("eur");
    expect(mainCurrency()).toBe("usd");
    expect(countByStatus([{ status: "a" }, { status: "b" }, { status: "a" }])).toEqual({ a: 2, b: 1 });
  });
});
