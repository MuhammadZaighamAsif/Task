import { describe, expect, it } from "vitest";
import { autoSuggestions, buildChartPrompt, dateBucketFor, isGroupable, mergeSuggestions, parseChartSuggestions, profileColumns } from "./charts";
import { runQuery } from "./engine";
import type { Column, DataRow } from "./types";

const columns: Column[] = [
  { key: "order_id", label: "Order ID", type: "text" },
  { key: "date", label: "Order date", type: "date" },
  { key: "category", label: "Category", type: "text" },
  { key: "region", label: "Region", type: "text" },
  { key: "qty", label: "Quantity", type: "number" },
  { key: "total", label: "Total", type: "currency", currency: "USD" },
];

const categories = ["Audio", "Wearables", "Computing", "Accessories"];
const regions = ["North", "South"];
const rows: DataRow[] = Array.from({ length: 40 }, (_, i) => ({
  id: String(i),
  position: i,
  updatedAt: "",
  data: {
    order_id: `ORD-${1000 + i}`,
    date: `2026-${String((i % 6) + 1).padStart(2, "0")}-10`,
    category: categories[i % 4],
    region: regions[i % 2],
    qty: (i % 5) + 1,
    total: 100 + i,
  },
}));

const profiles = profileColumns(columns, rows);

describe("profileColumns", () => {
  it("counts distinct and filled values and the span of dates", () => {
    const category = profiles.find((p) => p.key === "category");
    expect(category).toMatchObject({ distinct: 4, filled: 40 });
    expect(category?.top).toHaveLength(4);
    expect(profiles.find((p) => p.key === "date")?.span).toEqual({ from: "2026-01-10", to: "2026-06-10" });
  });
});

describe("what makes a good grouping", () => {
  it("accepts a few categories and rejects one value per row", () => {
    expect(isGroupable(profiles.find((p) => p.key === "category")!, 40)).toBe(true);
    expect(isGroupable(profiles.find((p) => p.key === "order_id")!, 40)).toBe(false);
    expect(isGroupable(profiles.find((p) => p.key === "total")!, 40)).toBe(false);
  });
  it("buckets dates by month, by year when they span years, and skips a single day", () => {
    expect(dateBucketFor(profiles.find((p) => p.key === "date")!)).toBe("month");
    expect(dateBucketFor({ ...profiles[1], span: { from: "2022-01-01", to: "2026-01-01" } })).toBe("year");
    expect(dateBucketFor({ ...profiles[1], span: { from: "2026-01-01", to: "2026-01-20" } })).toBeNull();
  });
});

describe("autoSuggestions", () => {
  const suggestions = autoSuggestions(columns, profiles, rows.length);
  it("proposes a trend and the clearest breakdowns, money first, and every one computes into groups", () => {
    expect(suggestions.length).toBeGreaterThanOrEqual(3);
    expect(suggestions[0].plan.aggregate).toMatchObject({ fn: "sum", column: "total", groupBy: "date", bucket: "month" });
    for (const s of suggestions) {
      const result = runQuery(rows, columns, s.plan);
      expect(result.kind).toBe("groups");
      expect(s.source).toBe("auto");
    }
  });
  it("never charts ids or the quantity-like measure over the money one", () => {
    expect(suggestions.some((s) => s.plan.aggregate?.groupBy === "order_id")).toBe(false);
    expect(suggestions.every((s) => s.plan.aggregate?.column !== "qty")).toBe(true);
  });
  it("counts rows when there is nothing to add up", () => {
    const text = columns.filter((c) => c.type === "text" || c.type === "date");
    const none = autoSuggestions(text, profileColumns(text, rows), rows.length);
    expect(none.every((s) => s.plan.aggregate?.fn === "count")).toBe(true);
  });
});

describe("parseChartSuggestions", () => {
  const reply = (charts: unknown) => JSON.stringify({ charts });

  it("accepts valid picks and removes digits from the model's wording", () => {
    const parsed = parseChartSuggestions(
      reply([{ title: "Sales by Category", why: "Shows the top 3 categories.", fn: "sum", column: "total", groupBy: "category" }]),
      columns,
      profiles,
      rows.length,
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ source: "ai", title: "Sales by Category", plan: { aggregate: { fn: "sum", column: "total", groupBy: "category" } } });
    expect(parsed[0].reason).not.toMatch(/\d/);
  });

  it("drops anything that does not check out against the real columns", () => {
    const bad = [
      { title: "a", fn: "sum", column: "total", groupBy: "order_id" }, // one value per row
      { title: "b", fn: "sum", column: "category", groupBy: "region" }, // not a number
      { title: "c", fn: "sum", groupBy: "region" }, // no measure
      { title: "d", fn: "median", column: "total", groupBy: "region" }, // unknown function
      { title: "e", fn: "count", groupBy: "nope" }, // unknown column
      { title: "f", fn: "count", groupBy: "total" }, // a number is not a category
    ];
    expect(parseChartSuggestions(reply(bad), columns, profiles, rows.length)).toEqual([]);
  });

  it("handles a date trend, a code fence, and replies that are not JSON", () => {
    const fenced = "```json\n" + reply([{ title: "Sales per month", fn: "sum", column: "total", groupBy: "date", bucket: "month" }]) + "\n```";
    expect(parseChartSuggestions(fenced, columns, profiles, rows.length)[0].plan.aggregate?.bucket).toBe("month");
    expect(parseChartSuggestions("not json", columns, profiles, rows.length)).toEqual([]);
    expect(parseChartSuggestions(JSON.stringify({ charts: "x" }), columns, profiles, rows.length)).toEqual([]);
  });

  it("keeps at most four and skips repeats", () => {
    const same = { title: "x", fn: "count", groupBy: "region" };
    expect(parseChartSuggestions(reply([same, same, same]), columns, profiles, rows.length)).toHaveLength(1);
  });
});

describe("mergeSuggestions", () => {
  it("puts AI picks first, fills from code's, and never repeats a chart", () => {
    const auto = autoSuggestions(columns, profiles, rows.length);
    const ai = parseChartSuggestions(JSON.stringify({ charts: [{ title: "By region", fn: "count", groupBy: "region" }] }), columns, profiles, rows.length);
    const merged = mergeSuggestions(ai, auto);
    expect(merged[0].source).toBe("ai");
    expect(merged.length).toBeLessThanOrEqual(4);
    const keys = merged.map((m) => JSON.stringify(m.plan.aggregate));
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(merged.map((m) => m.id)).size).toBe(merged.length);
  });
});

describe("buildChartPrompt", () => {
  it("describes the columns and never includes row data beyond a few common values", () => {
    const { system, user } = buildChartPrompt({ datasetName: "Sales", rowCount: 40, profiles });
    expect(system).toContain("never calculate");
    expect(user).toContain('key "category"');
    expect(user).toContain("4 distinct");
    expect(user).not.toContain("ORD-1039");
  });
});
