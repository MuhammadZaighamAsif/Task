export type UsageRow = { day: string; count: number | null };

export type DayUsage = {
  /** ISO date (YYYY-MM-DD, UTC). */
  date: string;
  /** Short weekday, e.g. "Mon". */
  weekday: string;
  /** Long label for assistive tech and tooltips, e.g. "Mon, Dec 15". */
  label: string;
  total: number;
  isToday: boolean;
};

const MS_PER_DAY = 86_400_000;

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

/** ISO dates (UTC) for the last `days` days ending at `now`, oldest first. */
export function lastDays(now: Date, days = 7): string[] {
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    out.push(new Date(todayMs - i * MS_PER_DAY).toISOString().slice(0, 10));
  }
  return out;
}

const weekdayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const labelFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** Sum usage rows (any kind) per day over the last `days` days, filling gaps with zero. */
export function buildUsageSeries(rows: readonly UsageRow[], now: Date, days = 7): DayUsage[] {
  const dates = lastDays(now, days);
  const totals = new Map<string, number>(dates.map((d) => [d, 0]));
  for (const row of rows) {
    const key = row.day.slice(0, 10);
    const current = totals.get(key);
    if (current === undefined) continue;
    totals.set(key, current + Math.max(0, row.count ?? 0));
  }
  const today = dates[dates.length - 1];
  return dates.map((date) => ({
    date,
    weekday: weekdayFormat.format(utcDate(date)),
    label: labelFormat.format(utcDate(date)),
    total: totals.get(date) ?? 0,
    isToday: date === today,
  }));
}

export function seriesTotal(series: readonly DayUsage[]): number {
  return series.reduce((sum, d) => sum + d.total, 0);
}

export function seriesMax(series: readonly DayUsage[]): number {
  return series.reduce((max, d) => Math.max(max, d.total), 0);
}

/** Bar height as a percentage (0-100) of the tallest bar. */
export function barPercent(total: number, max: number): number {
  if (max <= 0 || total <= 0) return 0;
  return Math.min(100, Math.round((total / max) * 100));
}

/**
 * One-paragraph text alternative for the usage chart, e.g.
 * "12 actions in the last 7 days. Busiest day: Tue, Dec 15 with 8. Today: 3."
 */
export function describeSeries(series: readonly DayUsage[]): string {
  const total = seriesTotal(series);
  const noun = (n: number) => (n === 1 ? "action" : "actions");
  if (total === 0) return `No actions in the last ${series.length} days.`;
  const max = seriesMax(series);
  const busiest = series.find((d) => d.total === max);
  const today = series.find((d) => d.isToday);
  const parts = [`${total} ${noun(total)} in the last ${series.length} days.`];
  if (busiest) parts.push(`Busiest day: ${busiest.label} with ${busiest.total}.`);
  if (today) parts.push(`Today: ${today.total}.`);
  return parts.join(" ");
}
