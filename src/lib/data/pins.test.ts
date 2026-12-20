import { describe, expect, it } from "vitest";
import { MAX_PINS, isPinKind, planKey, stableJson } from "./pins";

describe("pins", () => {
  it("gives the same key whatever the key order", () => {
    const a = { aggregate: { fn: "sum", column: "total", groupBy: "date", bucket: "month" }, filters: [{ column: "x", op: "eq", value: 1 }], match: "all" };
    const b = { match: "all", filters: [{ value: 1, op: "eq", column: "x" }], aggregate: { bucket: "month", groupBy: "date", column: "total", fn: "sum" } };
    expect(planKey(a as never)).toBe(planKey(b as never));
  });

  it("tells different questions apart", () => {
    const base = { filters: [], match: "all" as const };
    expect(planKey({ ...base, aggregate: { fn: "sum", column: "a", groupBy: "b" } })).not.toBe(planKey({ ...base, aggregate: { fn: "avg", column: "a", groupBy: "b" } }));
  });

  it("ignores undefined fields and keeps array order", () => {
    expect(stableJson({ a: undefined, b: 1 })).toBe('{"b":1}');
    expect(stableJson([2, 1])).toBe("[2,1]");
  });

  it("accepts only known kinds", () => {
    expect(isPinKind("donut")).toBe(true);
    expect(isPinKind("pie")).toBe(false);
    expect(isPinKind(null)).toBe(false);
  });

  it("caps the number of pins", () => {
    expect(MAX_PINS).toBeGreaterThan(0);
  });
});
