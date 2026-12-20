import { describe, expect, it } from "vitest";
import { alertValue, buildAlertPlan, conditionText, defaultAlertName, evaluateAlert, isTriggered } from "./alerts";
import type { Column, DataRow } from "./types";

const columns: Column[] = [
  { key: "status", label: "Status", type: "text" },
  { key: "amount", label: "Amount", type: "currency", currency: "USD" },
  { key: "paid", label: "Paid", type: "boolean" },
];
const rows: DataRow[] = [
  { id: "1", position: 0, updatedAt: "", data: { status: "Unpaid", amount: 100, paid: false } },
  { id: "2", position: 1, updatedAt: "", data: { status: "Unpaid", amount: 250, paid: false } },
  { id: "3", position: 2, updatedAt: "", data: { status: "Paid", amount: 50, paid: true } },
];

describe("isTriggered", () => {
  it("compares with each operator", () => {
    expect(isTriggered(5, "gt", 4)).toBe(true);
    expect(isTriggered(4, "gt", 4)).toBe(false);
    expect(isTriggered(4, "gte", 4)).toBe(true);
    expect(isTriggered(3, "lt", 4)).toBe(true);
    expect(isTriggered(4, "lte", 4)).toBe(true);
    expect(isTriggered(4, "eq", 4)).toBe(true);
    expect(isTriggered(5, "eq", 4)).toBe(false);
  });

  it("never trips on a number that is not there", () => {
    expect(isTriggered(null, "lt", 100)).toBe(false);
    expect(isTriggered(Number.NaN, "lt", 100)).toBe(false);
  });
});

describe("buildAlertPlan and evaluateAlert", () => {
  it("counts rows that match a filter", () => {
    const built = buildAlertPlan({ fn: "count", filter: { column: "status", op: "eq", value: "Unpaid" } }, columns);
    expect(built.ok).toBe(true);
    if (built.ok) expect(evaluateAlert(rows, columns, built.plan)).toBe(2);
  });

  it("sums a column", () => {
    const built = buildAlertPlan({ fn: "sum", column: "amount" }, columns);
    expect(built.ok && evaluateAlert(rows, columns, built.plan)).toBe(400);
  });

  it("filters on a number", () => {
    const built = buildAlertPlan({ fn: "count", filter: { column: "amount", op: "gt", value: "99" } }, columns);
    expect(built.ok && evaluateAlert(rows, columns, built.plan)).toBe(2);
  });

  it("reads yes as true for a boolean column", () => {
    const built = buildAlertPlan({ fn: "count", filter: { column: "paid", op: "eq", value: "yes" } }, columns);
    expect(built.ok && evaluateAlert(rows, columns, built.plan)).toBe(1);
  });

  it("asks for what is missing", () => {
    expect(buildAlertPlan({ fn: "sum" }, columns)).toMatchObject({ ok: false });
    expect(buildAlertPlan({ fn: "sum", column: "status" }, columns)).toMatchObject({ ok: false });
    expect(buildAlertPlan({ fn: "count", filter: { column: "status", op: "eq", value: " " } }, columns)).toMatchObject({ ok: false });
    expect(buildAlertPlan({ fn: "count", filter: { column: "amount", op: "gt", value: "abc" } }, columns)).toMatchObject({ ok: false });
  });

  it("gives null, not a trip, when a column is gone", () => {
    const built = buildAlertPlan({ fn: "sum", column: "amount" }, columns);
    expect(built.ok && evaluateAlert(rows, columns.filter((c) => c.key !== "amount"), built.plan)).toBeNull();
  });

  it("reads the number out of a result", () => {
    expect(alertValue({ kind: "value", label: "x", value: 7 })).toBe(7);
    expect(alertValue({ kind: "groups", label: "x", groups: [] })).toBeNull();
  });
});

describe("text", () => {
  it("says the condition in words", () => {
    expect(conditionText("gt", 1000)).toBe("is above 1,000");
    expect(conditionText("lte", 2.5)).toBe("is at most 2.5");
  });

  it("names an alert", () => {
    const built = buildAlertPlan({ fn: "sum", column: "amount", filter: { column: "status", op: "eq", value: "Unpaid" } }, columns);
    expect(built.ok && defaultAlertName(built.plan, columns)).toContain("Total of Amount where");
  });
});
