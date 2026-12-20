import { describe, expect, it } from "vitest";
import type { Column, DataRow, QueryResult } from "@/lib/data/types";
import { MAX_BARS, availableKinds, buildChart, dateKeyLabel, formatCompact, niceAxis, niceCeil, withKind } from "./chart-data";

type Groups = Extract<QueryResult, { kind: "groups" }>;

const groups = (pairs: [string | null, number][], extra: Partial<Groups> = {}): Groups => ({
  kind: "groups",
  label: "Number of rows by Status",
  groups: pairs.map(([key, value]) => ({ key, value })),
  fn: "count",
  ...extra,
});

describe("buildChart: grouped results", () => {
  it("draws horizontal bars, largest first", () => {
    const chart = buildChart(groups([["Paid", 3], ["Unpaid", 9], ["Late", 5]]));
    expect(chart?.kind).toBe("bars");
    expect(chart?.points.map((p) => p.label)).toEqual(["Unpaid", "Late", "Paid"]);
    expect(chart?.max).toBe(9);
    expect(chart?.note).toBeNull();
  });

  it("formats sums with the column currency", () => {
    const chart = buildChart(
      groups([["Paid", 1200], ["Unpaid", 300.5]], { fn: "sum", valueColumn: { label: "Amount", type: "currency", currency: "USD" } }),
    );
    expect(chart?.points.map((p) => p.text)).toEqual(["$1,200.00", "$300.50"]);
  });

  it("formats counts as plain numbers even when the value column is a currency", () => {
    const chart = buildChart(groups([["A", 1200], ["B", 3]], { valueColumn: { label: "Amount", type: "currency", currency: "USD" } }));
    expect(chart?.points.map((p) => p.text)).toEqual(["1,200", "3"]);
  });

  it("names empty and boolean keys", () => {
    const chart = buildChart({ kind: "groups", label: "x", fn: "count", groups: [{ key: null, value: 2 }, { key: true, value: 1 }] });
    expect(chart?.points.map((p) => p.label)).toEqual(["(empty)", "Yes"]);
  });

  it("folds the tail of a count into Other when the engine did not cut it", () => {
    const pairs: [string, number][] = Array.from({ length: 16 }, (_, i) => [`G${i}`, 100 - i]);
    const chart = buildChart(groups(pairs));
    expect(chart?.points).toHaveLength(MAX_BARS + 1);
    const other = chart?.points[MAX_BARS];
    expect(other?.other).toBe(true);
    expect(other?.value).toBe(pairs.slice(MAX_BARS).reduce((s, [, v]) => s + v, 0));
    expect(other?.label).toBe("Other (4)");
  });

  it("does not invent an Other total for averages or when the engine cut the list", () => {
    const pairs: [string, number][] = Array.from({ length: 15 }, (_, i) => [`G${i}`, 50 - i]);
    const avg = buildChart(groups(pairs, { fn: "avg" }));
    expect(avg?.points).toHaveLength(MAX_BARS);
    expect(avg?.note).toContain("3 more groups");
    const capped: [string, number][] = Array.from({ length: 20 }, (_, i) => [`G${i}`, 50 - i]);
    const cut = buildChart(groups(capped));
    expect(cut?.points.some((p) => p.other)).toBe(false);
    expect(cut?.note).toContain("8 more groups");
  });

  it("returns null when a chart would not help", () => {
    expect(buildChart(groups([["Only", 4]]))).toBeNull();
    expect(buildChart(groups([]))).toBeNull();
    expect(buildChart(groups([["A", 5], ["B", -2]]))).toBeNull();
    expect(buildChart({ kind: "value", label: "Total", value: 3 })).toBeNull();
  });

  it("summarises the chart for screen readers", () => {
    const chart = buildChart(groups([["Paid", 3], ["Unpaid", 9]]));
    expect(chart?.summary).toBe("Bar chart of Number of rows by Status. Unpaid 9, Paid 3.");
    const many = buildChart(groups(Array.from({ length: 9 }, (_, i) => [`G${i}`, 9 - i] as [string, number])));
    expect(many?.summary).toContain("and 3 more");
  });
});

describe("buildChart: time series", () => {
  const monthly = (pairs: [string | null, number][]) =>
    groups(pairs, { groupColumn: { label: "Due date", type: "date", bucket: "month" }, fn: "sum", label: "Total Amount by Due date" });

  it("orders by date, labels months and leaves undated rows out", () => {
    const chart = buildChart(monthly([["2026-03", 17], ["2026-01", 5], [null, 1]]));
    expect(chart?.kind).toBe("columns");
    expect(chart?.points.map((p) => p.label)).toEqual(["Jan 2026", "Mar 2026"]);
    expect(chart?.note).toContain("1 group without a date is only in the table");
  });

  it("switches to a line beyond a dozen points", () => {
    const pairs = Array.from({ length: 14 }, (_, i) => [`2025-${String((i % 12) + 1).padStart(2, "0")}`, i] as [string, number]);
    const unique = pairs.map(([key], i) => [i < 12 ? key : `2026-${String(i - 11).padStart(2, "0")}`, i] as [string, number]);
    expect(buildChart(monthly(unique))?.kind).toBe("line");
  });

  it("treats a date column without a bucket as a time series too", () => {
    const chart = buildChart(groups([["2026-02-10", 2], ["2026-02-01", 1]], { groupColumn: { label: "Due", type: "date" } }));
    expect(chart?.points.map((p) => p.label)).toEqual(["Feb 1, 2026", "Feb 10, 2026"]);
  });

  it("needs two dated points", () => {
    expect(buildChart(monthly([["2026-01", 5], [null, 2]]))).toBeNull();
  });

  it("labels years and months", () => {
    expect(dateKeyLabel("2026", "year")).toBe("2026");
    expect(dateKeyLabel("2026-12", "month")).toBe("Dec 2026");
  });
});

describe("buildChart: top-N rows", () => {
  const columns: Column[] = [
    { key: "name", label: "Customer", type: "text" },
    { key: "amount", label: "Amount", type: "currency", currency: "PKR" },
  ];
  const row = (i: number, name: string | null, amount: unknown): DataRow => ({
    id: `r${i}`,
    position: i,
    updatedAt: "",
    data: { name, amount: amount as number },
  });
  const rowsResult = (rows: DataRow[], over: Partial<Extract<QueryResult, { kind: "rows" }>> = {}): QueryResult => ({
    kind: "rows",
    total: rows.length,
    rows,
    columns,
    sort: { column: "amount", direction: "desc" },
    ...over,
  });

  it("charts a sorted numeric column against the first text column", () => {
    const chart = buildChart(rowsResult([row(1, "Ali", 4500), row(2, "Sara", 1200), row(3, "Omar", null)]));
    expect(chart?.title).toBe("Highest 2 by Amount");
    expect(chart?.points.map((p) => p.label)).toEqual(["Ali", "Sara"]);
    expect(chart?.points[0].text).toContain("4,500");
  });

  it("does not chart unsorted lists or sorts on a non-numeric column", () => {
    expect(buildChart(rowsResult([row(1, "A", 1), row(2, "B", 2)], { sort: undefined }))).toBeNull();
    expect(buildChart(rowsResult([row(1, "A", 1), row(2, "B", 2)], { sort: { column: "name", direction: "asc" } }))).toBeNull();
  });

  it("caps the bars and says how many rows are only in the table", () => {
    const many = Array.from({ length: 20 }, (_, i) => row(i, `P${i}`, 100 - i));
    const chart = buildChart(rowsResult(many));
    expect(chart?.points).toHaveLength(MAX_BARS);
    expect(chart?.note).toBe("8 more rows are in the table.");
  });

  it("needs at least two values", () => {
    expect(buildChart(rowsResult([row(1, "A", 5)]))).toBeNull();
  });

  it("labels an empty name", () => {
    expect(buildChart(rowsResult([row(1, null, 9), row(2, "B", 5)]))?.points[0].label).toBe("(empty)");
  });
});

describe("scale helpers", () => {
  it("rounds up to an easy number", () => {
    expect(niceCeil(0)).toBe(1);
    expect(niceCeil(7)).toBe(10);
    expect(niceCeil(1200)).toBe(2000);
    expect(niceCeil(0.034)).toBeCloseTo(0.05);
    expect(niceCeil(100)).toBe(100);
  });

  it("builds a round axis", () => {
    expect(niceAxis(2_688_300, 5)).toEqual({ top: 3_000_000, ticks: [0, 1_000_000, 2_000_000, 3_000_000] });
    expect(niceAxis(0, 3)).toEqual({ top: 1, ticks: [0, 1] });
    expect(niceAxis(100, 3).ticks).toEqual([0, 50, 100]);
  });
  it("formats compact numbers", () => {
    expect(formatCompact(1200)).toBe("1.2K");
    expect(formatCompact(3_400_000)).toBe("3.4M");
  });
});

describe("chart kinds", () => {
  const category = (pairs: [string | null, number][], extra: Partial<Groups> = {}) => buildChart(groups(pairs, extra));
  const monthly = (pairs: [string, number][]) =>
    buildChart({
      kind: "groups",
      label: "Total by Date (per month)",
      fn: "sum",
      groupColumn: { label: "Date", type: "date", bucket: "month" },
      groups: pairs.map(([key, value]) => ({ key, value })),
    });

  it("offers bars, columns and a donut for a few parts of a whole", () => {
    const chart = category([["Paid", 5], ["Unpaid", 3], ["Late", 2]]);
    expect(chart).toMatchObject({ temporal: false, additive: true, total: 10 });
    expect(availableKinds(chart!)).toEqual(["bars", "columns", "donut"]);
  });

  it("offers no donut for averages, many groups, or zero parts, and no columns for many categories", () => {
    const avg = category([["A", 5], ["B", 3]], { fn: "avg" });
    expect(avg?.additive).toBe(false);
    expect(availableKinds(avg!)).toEqual(["bars", "columns"]);
    const many = category(Array.from({ length: 9 }, (_, i): [string, number] => [`G${i}`, i + 1]));
    expect(availableKinds(many!)).toEqual(["bars"]);
    const zero = category([["A", 5], ["B", 0]]);
    expect(availableKinds(zero!)).not.toContain("donut");
  });

  it("offers columns, line and area for a trend, never a donut", () => {
    const chart = monthly([["2026-01", 10], ["2026-02", 20], ["2026-03", 15]]);
    expect(chart?.temporal).toBe(true);
    expect(availableKinds(chart!)).toEqual(["columns", "line", "area"]);
  });

  it("keeps the numbers and renames the chart when drawn another way", () => {
    const chart = category([["Paid", 5], ["Unpaid", 3]])!;
    const donut = withKind(chart, "donut");
    expect(donut.kind).toBe("donut");
    expect(donut.points).toBe(chart.points);
    expect(donut.summary.startsWith("Donut chart of")).toBe(true);
    expect(withKind(chart, "bars")).toBe(chart);
  });

  it("does not treat a top-N list of rows as parts of a whole", () => {
    const rows = buildChart({
      kind: "rows",
      total: 2,
      sort: { column: "amount", direction: "desc" },
      columns: [
        { key: "name", label: "Name", type: "text" },
        { key: "amount", label: "Amount", type: "number" },
      ],
      rows: [
        { id: "1", position: 0, updatedAt: "", data: { name: "A", amount: 9 } },
        { id: "2", position: 1, updatedAt: "", data: { name: "B", amount: 4 } },
      ],
    });
    expect(rows?.additive).toBe(false);
    expect(availableKinds(rows!)).not.toContain("donut");
  });
});
