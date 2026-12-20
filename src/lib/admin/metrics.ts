/**
 * Pure calculations behind the admin dashboard. Inputs are plain rows (no Supabase or Stripe types), so
 * every figure is unit-tested and the pages only display what these return.
 */

export const DAY_MS = 86_400_000;

export type AuthUserRow = {
  id: string;
  email: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
  isGuest: boolean;
};

export type ProfileRow = {
  id: string;
  displayName: string | null;
  plan: "free" | "pro";
  stripeCustomerId: string | null;
  planRenewsAt: string | null;
  trialUsedAt: string | null;
  weeklyReport: boolean;
};

export type UsageRow = { userId: string; kind: "generation" | "npc_message" | "regeneration"; day: string; count: number };
export type DatasetRowInfo = { id: string; ownerId: string; name: string; sourceFilename: string | null; rowCount: number; createdAt: string };

export type Snapshot = {
  users: AuthUserRow[];
  profiles: ProfileRow[];
  usage: UsageRow[];
  datasets: DatasetRowInfo[];
  /** True when a list hit its safety cap, so totals are lower bounds. */
  truncated: boolean;
};

const utcDay = (date: Date) => date.toISOString().slice(0, 10);

/** The last `days` UTC dates ending today, oldest first, as YYYY-MM-DD. */
export function lastDates(now: Date, days: number): string[] {
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) out.push(utcDay(new Date(now.getTime() - i * DAY_MS)));
  return out;
}

export type DayPoint = { date: string; value: number };

/** Sign-ups per day for real accounts (guests are not customers). */
export function signupSeries(users: readonly AuthUserRow[], now: Date, days: number): DayPoint[] {
  const counts = new Map<string, number>();
  for (const user of users) {
    if (user.isGuest) continue;
    const day = user.createdAt.slice(0, 10);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return lastDates(now, days).map((date) => ({ date, value: counts.get(date) ?? 0 }));
}

/** Metered actions per day. `kind` narrows to one of them. */
export function usageSeries(usage: readonly UsageRow[], now: Date, days: number, kind?: UsageRow["kind"]): DayPoint[] {
  const totals = new Map<string, number>();
  for (const row of usage) {
    if (kind && row.kind !== kind) continue;
    totals.set(row.day, (totals.get(row.day) ?? 0) + row.count);
  }
  return lastDates(now, days).map((date) => ({ date, value: totals.get(date) ?? 0 }));
}

export type OverviewStats = {
  totalUsers: number;
  guests: number;
  newToday: number;
  new7d: number;
  new30d: number;
  proUsers: number;
  freeUsers: number;
  /** Share of real accounts on Pro, 0 to 100. */
  proShare: number;
  /** Pro accounts whose subscription is a card-free trial still running or used. */
  trialsStarted: number;
  /** Real accounts that did something metered today. */
  activeToday: number;
  active7d: number;
  messagesToday: number;
  healthChecksToday: number;
  importsToday: number;
  spreadsheets: number;
  rowsStored: number;
  weeklyReportOptIns: number;
};

export function buildOverview(snapshot: Snapshot, now: Date): OverviewStats {
  const today = utcDay(now);
  const weekAgo = utcDay(new Date(now.getTime() - 6 * DAY_MS));
  const real = snapshot.users.filter((u) => !u.isGuest);
  const realIds = new Set(real.map((u) => u.id));
  const since = (days: number) => now.getTime() - days * DAY_MS;
  const created = (u: AuthUserRow) => Date.parse(u.createdAt);

  const profilesById = new Map(snapshot.profiles.map((p) => [p.id, p]));
  const realProfiles = real.map((u) => profilesById.get(u.id)).filter((p): p is ProfileRow => Boolean(p));
  const proUsers = realProfiles.filter((p) => p.plan === "pro").length;

  const activeIds = (from: string) =>
    new Set(snapshot.usage.filter((r) => r.day >= from && r.count > 0 && realIds.has(r.userId)).map((r) => r.userId));
  const sumToday = (kind: UsageRow["kind"]) =>
    snapshot.usage.filter((r) => r.day === today && r.kind === kind).reduce((total, r) => total + r.count, 0);

  return {
    totalUsers: real.length,
    guests: snapshot.users.length - real.length,
    newToday: real.filter((u) => u.createdAt.slice(0, 10) === today).length,
    new7d: real.filter((u) => created(u) >= since(7)).length,
    new30d: real.filter((u) => created(u) >= since(30)).length,
    proUsers,
    freeUsers: real.length - proUsers,
    proShare: real.length === 0 ? 0 : Math.round((proUsers / real.length) * 1000) / 10,
    trialsStarted: realProfiles.filter((p) => p.trialUsedAt !== null).length,
    activeToday: activeIds(today).size,
    active7d: activeIds(weekAgo).size,
    messagesToday: sumToday("npc_message"),
    healthChecksToday: sumToday("generation"),
    importsToday: sumToday("regeneration"),
    spreadsheets: snapshot.datasets.filter((d) => realIds.has(d.ownerId)).length,
    rowsStored: snapshot.datasets.filter((d) => realIds.has(d.ownerId)).reduce((total, d) => total + d.rowCount, 0),
    weeklyReportOptIns: realProfiles.filter((p) => p.weeklyReport).length,
  };
}

export type UserSummary = {
  id: string;
  email: string;
  name: string | null;
  plan: "free" | "pro";
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
  trialUsed: boolean;
  stripeCustomerId: string | null;
  spreadsheets: number;
  rows: number;
  /** Metered actions in the last 7 days (all kinds). */
  actions7d: number;
  /** The last day (YYYY-MM-DD) with any metered action, or null. */
  lastActiveDay: string | null;
};

/** One row per real account, newest first. */
export function buildUserSummaries(snapshot: Snapshot, now: Date): UserSummary[] {
  const weekAgo = utcDay(new Date(now.getTime() - 6 * DAY_MS));
  const profiles = new Map(snapshot.profiles.map((p) => [p.id, p]));
  const sheets = new Map<string, { count: number; rows: number }>();
  for (const d of snapshot.datasets) {
    const entry = sheets.get(d.ownerId) ?? { count: 0, rows: 0 };
    entry.count += 1;
    entry.rows += d.rowCount;
    sheets.set(d.ownerId, entry);
  }
  const actions = new Map<string, { week: number; last: string | null }>();
  for (const r of snapshot.usage) {
    if (r.count <= 0) continue;
    const entry = actions.get(r.userId) ?? { week: 0, last: null };
    if (r.day >= weekAgo) entry.week += r.count;
    if (!entry.last || r.day > entry.last) entry.last = r.day;
    actions.set(r.userId, entry);
  }

  return snapshot.users
    .filter((u) => !u.isGuest)
    .map((u): UserSummary => {
      const profile = profiles.get(u.id);
      return {
        id: u.id,
        email: u.email ?? "(no email)",
        name: profile?.displayName ?? null,
        plan: profile?.plan === "pro" ? "pro" : "free",
        createdAt: u.createdAt,
        lastSignInAt: u.lastSignInAt,
        confirmed: u.confirmed,
        trialUsed: profile?.trialUsedAt != null,
        stripeCustomerId: profile?.stripeCustomerId ?? null,
        spreadsheets: sheets.get(u.id)?.count ?? 0,
        rows: sheets.get(u.id)?.rows ?? 0,
        actions7d: actions.get(u.id)?.week ?? 0,
        lastActiveDay: actions.get(u.id)?.last ?? null,
      };
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export type UserFilter = { query?: string; plan?: "free" | "pro" | "all" };

/** Search by email, name or id, and narrow by plan. */
export function filterUsers(users: readonly UserSummary[], filter: UserFilter): UserSummary[] {
  const q = filter.query?.trim().toLowerCase() ?? "";
  return users.filter((u) => {
    if (filter.plan && filter.plan !== "all" && u.plan !== filter.plan) return false;
    if (!q) return true;
    return u.email.toLowerCase().includes(q) || (u.name?.toLowerCase().includes(q) ?? false) || u.id.toLowerCase().startsWith(q);
  });
}

export function paginate<T>(items: readonly T[], page: number, perPage: number): { items: T[]; page: number; pages: number; total: number } {
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const safe = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { items: items.slice((safe - 1) * perPage, safe * perPage), page: safe, pages, total: items.length };
}

/** A spreadsheet cell safe to open in Excel: a leading = + - @ would otherwise run as a formula. */
export function csvCell(value: string | number | boolean | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function usersToCsv(users: readonly UserSummary[]): string {
  const header = ["email", "name", "plan", "joined", "last_sign_in", "email_confirmed", "trial_used", "spreadsheets", "rows", "actions_7d", "last_active_day", "stripe_customer"];
  const lines = users.map((u) =>
    [u.email, u.name, u.plan, u.createdAt, u.lastSignInAt, u.confirmed, u.trialUsed, u.spreadsheets, u.rows, u.actions7d, u.lastActiveDay, u.stripeCustomerId].map(csvCell).join(","),
  );
  return [header.join(","), ...lines].join("\r\n");
}

/* ------------------------------- Payments -------------------------------- */

export type ChargeLike = {
  id: string;
  created: number;
  amount: number;
  amountRefunded: number;
  currency: string;
  status: string;
};

export type SubscriptionLike = {
  id: string;
  status: string;
  currency: string;
  /** Recurring price in minor units for one billing period, times quantity. */
  periodAmount: number;
  interval: "month" | "year" | "week" | "day";
  intervalCount: number;
  cancelAtPeriodEnd: boolean;
};

/** A subscription's price spread over a month, in minor units. */
export function monthlyAmount(sub: Pick<SubscriptionLike, "periodAmount" | "interval" | "intervalCount">): number {
  const count = Math.max(1, sub.intervalCount);
  switch (sub.interval) {
    case "year":
      return sub.periodAmount / (12 * count);
    case "month":
      return sub.periodAmount / count;
    case "week":
      return (sub.periodAmount * 52) / (12 * count);
    case "day":
      return (sub.periodAmount * 365) / (12 * count);
  }
}

/** Subscriptions that pay now: active, or past due (still billed, just late). Trials and cancelled ones do not. */
export const PAYING_STATUSES = ["active", "past_due"] as const;

/** Monthly recurring revenue per currency, in minor units, rounded. */
export function monthlyRecurringRevenue(subs: readonly SubscriptionLike[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const sub of subs) {
    if (!(PAYING_STATUSES as readonly string[]).includes(sub.status)) continue;
    totals[sub.currency] = (totals[sub.currency] ?? 0) + monthlyAmount(sub);
  }
  return Object.fromEntries(Object.entries(totals).map(([currency, amount]) => [currency, Math.round(amount)]));
}

export type RevenueSummary = { gross: number; refunded: number; net: number; payments: number; failed: number };

/** Money collected per currency since a point in time: succeeded charges, refunds taken off, and a count of failures. */
export function revenueSince(charges: readonly ChargeLike[], sinceSeconds: number): Record<string, RevenueSummary> {
  const out: Record<string, RevenueSummary> = {};
  for (const charge of charges) {
    if (charge.created < sinceSeconds) continue;
    const entry = (out[charge.currency] ??= { gross: 0, refunded: 0, net: 0, payments: 0, failed: 0 });
    if (charge.status === "succeeded") {
      entry.gross += charge.amount;
      entry.refunded += charge.amountRefunded;
      entry.payments += 1;
    } else if (charge.status === "failed") {
      entry.failed += 1;
    }
    entry.net = entry.gross - entry.refunded;
  }
  return out;
}

/** The currency with the most activity, used as the headline one. */
export function mainCurrency(...maps: Record<string, unknown>[]): string {
  const weight = new Map<string, number>();
  for (const map of maps) for (const currency of Object.keys(map)) weight.set(currency, (weight.get(currency) ?? 0) + 1);
  return [...weight.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "usd";
}

export function countByStatus<T extends { status: string }>(items: readonly T[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) out[item.status] = (out[item.status] ?? 0) + 1;
  return out;
}
