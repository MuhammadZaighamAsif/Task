import { describe, expect, it } from "vitest";
import { barPercent, buildUsageSeries, describeSeries, lastDays, seriesMax, seriesTotal } from "./usage-series";

const now = new Date("2026-12-17T10:30:00Z");

describe("lastDays", () => {
  it("returns 7 UTC dates ending today, oldest first", () => {
    const days = lastDays(now);
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-12-11");
    expect(days[6]).toBe("2026-12-17");
  });

  it("crosses month and year boundaries", () => {
    expect(lastDays(new Date("2027-01-02T00:00:00Z"), 4)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });
});

describe("buildUsageSeries", () => {
  it("sums multiple kinds per day and fills gaps with zero", () => {
    const series = buildUsageSeries(
      [
        { day: "2026-12-17", count: 3 },
        { day: "2026-12-17", count: 4 },
        { day: "2026-12-15", count: 2 },
      ],
      now,
    );
    expect(series).toHaveLength(7);
    expect(series[6]).toMatchObject({ date: "2026-12-17", total: 7, isToday: true, weekday: "Thu" });
    expect(series[4]).toMatchObject({ date: "2026-12-15", total: 2, isToday: false });
    expect(series[0].total).toBe(0);
    expect(seriesTotal(series)).toBe(9);
    expect(seriesMax(series)).toBe(7);
  });

  it("ignores rows outside the window, null counts and negatives", () => {
    const series = buildUsageSeries(
      [
        { day: "2026-12-01", count: 99 },
        { day: "2026-12-16", count: null },
        { day: "2026-12-16", count: -5 },
      ],
      now,
    );
    expect(seriesTotal(series)).toBe(0);
  });

  it("accepts timestamp-shaped day values", () => {
    const series = buildUsageSeries([{ day: "2026-12-17T00:00:00+00:00", count: 1 }], now);
    expect(series[6].total).toBe(1);
  });
});

describe("barPercent", () => {
  it("scales relative to the max", () => {
    expect(barPercent(5, 10)).toBe(50);
    expect(barPercent(10, 10)).toBe(100);
    expect(barPercent(0, 10)).toBe(0);
    expect(barPercent(3, 0)).toBe(0);
  });
});

describe("describeSeries", () => {
  it("says so when there is no usage", () => {
    expect(describeSeries(buildUsageSeries([], now))).toBe("No actions in the last 7 days.");
  });

  it("summarises total, busiest day and today", () => {
    const series = buildUsageSeries(
      [
        { day: "2026-12-15", count: 8 },
        { day: "2026-12-17", count: 3 },
      ],
      now,
    );
    expect(describeSeries(series)).toBe(
      "11 actions in the last 7 days. Busiest day: Tue, Dec 15 with 8. Today: 3.",
    );
  });

  it("uses the singular for one action", () => {
    const series = buildUsageSeries([{ day: "2026-12-17", count: 1 }], now);
    expect(describeSeries(series)).toContain("1 action in the last");
  });
});
