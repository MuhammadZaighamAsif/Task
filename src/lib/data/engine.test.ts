import { describe, expect, it } from "vitest";
import {
  ROW_ID_COLUMN,
  MAX_COMPARE_VALUES,
  MAX_DATE_BUCKETS,
  describeAction,
  buildCopiedRows,
  describeWhere,
  evaluateWhere,
  normalizeKey,
  runCompare,
  runQuery,
  validateCompare,
  validateCopy,
  validatePlan,
  validateQuery,
} from "./engine";
import type { Column, DataRow, Filter, Where } from "./types";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "email", label: "Email", type: "email" },
  { key: "amount", label: "Amount", type: "currency" },
  { key: "due", label: "Due date", type: "date" },
  { key: "paid", label: "Paid", type: "boolean" },
  { key: "status", label: "Status", type: "text" },
];

function row(i: number, data: DataRow["data"]): DataRow {
  return { id: `00000000-0000-4000-8000-00000000000${i}`, position: i, updatedAt: "2026-01-01T00:00:00Z", data };
}

const rows: DataRow[] = [
  row(1, { name: "Ali Raza", email: "ali@x.com", amount: 1200, due: "2026-01-10", paid: true, status: "Paid" }),
  row(2, { name: "Sara Khan", email: "sara@x.com", amount: 300.5, due: "2026-02-15", paid: false, status: "Unpaid" }),
  row(3, { name: "Omar Sheikh", email: null, amount: 4500, due: "2026-02-01", paid: false, status: "Overdue" }),
  row(4, { name: "ali raza", email: "ali2@x.com", amount: null, due: null, paid: true, status: "paid" }),
  row(5, { name: "Hira", email: "hira@x.com", amount: "N/A", due: "soon", paid: false, status: "Unpaid" }),
];

const where = (filters: Filter[], match: "all" | "any" = "all"): Where => ({ filters, match });
const matching = (w: Where) => rows.filter((r) => evaluateWhere(r.data, w, columns)).map((r) => r.position);

describe("evaluateWhere", () => {
  it("matches everything with no filters", () => {
    expect(matching(where([]))).toEqual([1, 2, 3, 4, 5]);
  });

  it("compares text case-insensitively", () => {
    expect(matching(where([{ column: "name", op: "eq", value: "ALI RAZA" }]))).toEqual([1, 4]);
    expect(matching(where([{ column: "name", op: "contains", value: "raza" }]))).toEqual([1, 4]);
    expect(matching(where([{ column: "name", op: "not_contains", value: "raza" }]))).toEqual([2, 3, 5]);
    expect(matching(where([{ column: "status", op: "neq", value: "paid" }]))).toEqual([2, 3, 5]);
  });

  it("compares numbers numerically and never matches non-numeric cells", () => {
    expect(matching(where([{ column: "amount", op: "gt", value: 1000 }]))).toEqual([1, 3]);
    expect(matching(where([{ column: "amount", op: "gte", value: 1200 }]))).toEqual([1, 3]);
    expect(matching(where([{ column: "amount", op: "lt", value: 1000 }]))).toEqual([2]);
    expect(matching(where([{ column: "amount", op: "lte", value: 300.5 }]))).toEqual([2]);
    expect(matching(where([{ column: "amount", op: "eq", value: "1,200" }]))).toEqual([1]);
    expect(matching(where([{ column: "amount", op: "neq", value: 1200 }]))).toEqual([2, 3, 4, 5]);
  });

  it("compares dates as ISO strings", () => {
    expect(matching(where([{ column: "due", op: "lt", value: "2026-02-10" }]))).toEqual([1, 3]);
    expect(matching(where([{ column: "due", op: "gte", value: "2026-02-01" }]))).toEqual([2, 3]);
    expect(matching(where([{ column: "due", op: "eq", value: "2026-01-10" }]))).toEqual([1]);
  });

  it("handles booleans, in lists and emptiness", () => {
    expect(matching(where([{ column: "paid", op: "eq", value: true }]))).toEqual([1, 4]);
    expect(matching(where([{ column: "status", op: "in", value: ["paid", "overdue"] }]))).toEqual([1, 3, 4]);
    expect(matching(where([{ column: "email", op: "is_empty" }]))).toEqual([3]);
    expect(matching(where([{ column: "email", op: "not_empty" }]))).toEqual([1, 2, 4, 5]);
    expect(matching(where([{ column: "email", op: "eq", value: null }]))).toEqual([3]);
  });

  it("supports any/all and ignores unknown columns safely", () => {
    const filters: Filter[] = [
      { column: "status", op: "eq", value: "Overdue" },
      { column: "amount", op: "lt", value: 400 },
    ];
    expect(matching(where(filters, "any"))).toEqual([2, 3]);
    expect(matching(where(filters, "all"))).toEqual([]);
    expect(matching(where([{ column: "nope", op: "eq", value: "x" }]))).toEqual([]);
  });

  it("selects rows by id through the __id pseudo column", () => {
    const plan = validatePlan({ kind: "delete", where: { filters: [{ column: ROW_ID_COLUMN, op: "in", value: [rows[1].id.toUpperCase()] }] } }, columns);
    expect(plan.ok).toBe(true);
  });
});

describe("runQuery keeps the filters it used", () => {
  const unpaid: Where = { filters: [{ column: "status", op: "eq", value: "Unpaid" }], match: "all" };
  it("returns them on rows, values and groups so the table can show the same rows", () => {
    const expected = { filters: [{ column: "status", op: "eq", value: "Unpaid" }], match: "all" };
    expect(runQuery(rows, columns, { ...unpaid })).toMatchObject({ kind: "rows", where: expected });
    expect(runQuery(rows, columns, { ...unpaid, aggregate: { fn: "count" } })).toMatchObject({ kind: "value", where: expected });
    expect(runQuery(rows, columns, { ...unpaid, aggregate: { fn: "count", groupBy: "status" } })).toMatchObject({ kind: "groups", where: expected });
  });
  it("leaves it out when every row was used", () => {
    expect(runQuery(rows, columns, { filters: [], match: "all" })).not.toHaveProperty("where");
  });
});

describe("runQuery", () => {
  it("filters, sorts (empty values last), limits and reports the full total", () => {
    const r = runQuery(rows, columns, { ...where([]), sort: { column: "amount", direction: "desc" }, limit: 2 });
    expect(r.kind).toBe("rows");
    if (r.kind !== "rows") return;
    expect(r.total).toBe(5);
    expect(r.rows.map((x) => x.position)).toEqual([3, 1]);
    const asc = runQuery(rows, columns, { ...where([]), sort: { column: "amount", direction: "asc" } });
    if (asc.kind !== "rows") return;
    expect(asc.rows.map((x) => x.position)).toEqual([2, 1, 3, 4, 5]);
  });

  it("defaults to 50 rows", () => {
    const many: DataRow[] = Array.from({ length: 120 }, (_, i) => row(i, { name: `n${i}` }));
    const r = runQuery(many, columns, where([]));
    if (r.kind !== "rows") throw new Error("expected rows");
    expect(r.rows).toHaveLength(50);
    expect(r.total).toBe(120);
  });

  it("aggregates", () => {
    const sum = runQuery(rows, columns, { ...where([]), aggregate: { fn: "sum", column: "amount" } });
    // One row holds "N/A" instead of a number: it is left out, and the result says so.
    expect(sum).toEqual({
      kind: "value",
      label: "Total Amount",
      value: 6000.5,
      skipped: 1,
      // The column (so the UI can show money) and how many rows were used, both worked out by code.
      valueColumn: { label: "Amount", type: "currency" },
      matched: 5,
      outOf: 5,
    });
    const avg = runQuery(rows, columns, { ...where([{ column: "paid", op: "eq", value: false }]), aggregate: { fn: "avg", column: "amount" } });
    expect(avg).toMatchObject({ value: 2400.25 });
    expect(runQuery(rows, columns, { ...where([]), aggregate: { fn: "min", column: "amount" } })).toMatchObject({ value: 300.5 });
    expect(runQuery(rows, columns, { ...where([]), aggregate: { fn: "max", column: "amount" } })).toMatchObject({ value: 4500 });
    expect(runQuery(rows, columns, { ...where([]), aggregate: { fn: "count" } })).toMatchObject({ label: "Number of rows", value: 5 });
    expect(runQuery(rows, columns, { ...where([]), aggregate: { fn: "count", column: "email" } })).toMatchObject({ value: 4 });
    expect(runQuery([], columns, { ...where([]), aggregate: { fn: "avg", column: "amount" } })).toMatchObject({ value: null });
  });

  it("reports which filters were used and how many rows were looked at", () => {
    const filtered = runQuery(rows, columns, where([{ column: "paid", op: "eq", value: false }]));
    if (filtered.kind !== "rows") throw new Error("expected rows");
    expect(filtered.scope).toMatch(/Paid/);
    expect(filtered.outOf).toBe(rows.length);
    const everything = runQuery(rows, columns, where([]));
    if (everything.kind !== "rows") throw new Error("expected rows");
    expect(everything.scope).toBeUndefined();
    const count = runQuery(rows, columns, { ...where([]), aggregate: { fn: "count" } });
    // A plain row count has no measured column, so it is never shown as money.
    expect(count).not.toHaveProperty("valueColumn");
    expect(count).toMatchObject({ matched: rows.length, outOf: rows.length });
  });

  it("groups case-insensitively, sorted by value desc", () => {
    const r = runQuery(rows, columns, { ...where([]), aggregate: { fn: "count", groupBy: "status" } });
    if (r.kind !== "groups") throw new Error("expected groups");
    expect(r.label).toBe("Number of rows by Status");
    expect(r.groups[0]).toEqual({ key: "Paid", value: 2 });
    expect(r.groups).toHaveLength(3);
    const sums = runQuery(rows, columns, { ...where([]), aggregate: { fn: "sum", column: "amount", groupBy: "status" } });
    if (sums.kind !== "groups") throw new Error("expected groups");
    expect(sums.groups[0]).toEqual({ key: "Overdue", value: 4500 });
  });

  it("caps groups at 20", () => {
    const many: DataRow[] = Array.from({ length: 40 }, (_, i) => row(i, { name: `n${i}` }));
    const r = runQuery(many, columns, { ...where([]), aggregate: { fn: "count", groupBy: "name" } });
    if (r.kind !== "groups") throw new Error("expected groups");
    expect(r.groups).toHaveLength(20);
  });
});

describe("validateQuery", () => {
  it("normalises columns (by label too) and coerces values", () => {
    const r = validateQuery(
      { filters: [{ column: "Amount", op: "gt", value: "1,000" }, { column: "due", op: "lte", value: "31/12/2026" }], match: "all", sort: { column: "Due date", direction: "desc" }, limit: 10 },
      columns,
    );
    expect(r).toEqual({
      ok: true,
      plan: {
        filters: [{ column: "amount", op: "gt", value: 1000 }, { column: "due", op: "lte", value: "2026-12-31" }],
        match: "all",
        sort: { column: "due", direction: "desc" },
        limit: 10,
      },
    });
  });

  it("rejects unknown columns and ops in plain language", () => {
    const a = validateQuery({ filters: [{ column: "phone", op: "eq", value: "1" }] }, columns);
    expect(a.ok).toBe(false);
    if (!a.ok) expect(a.error).toContain('no column called "phone"');
    const b = validateQuery({ filters: [{ column: "name", op: "like", value: "x" }] }, columns);
    expect(b.ok).toBe(false);
  });

  it("rejects values that don't fit the column", () => {
    const r = validateQuery({ filters: [{ column: "amount", op: "gt", value: "lots" }] }, columns);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("Amount");
    expect(validateQuery({ filters: [{ column: "paid", op: "gt", value: true }] }, columns).ok).toBe(false);
  });

  it("validates aggregates", () => {
    expect(validateQuery({ filters: [], aggregate: { fn: "sum", column: "name" } }, columns).ok).toBe(false);
    expect(validateQuery({ filters: [], aggregate: { fn: "sum" } }, columns).ok).toBe(false);
    expect(validateQuery({ filters: [], aggregate: { fn: "median", column: "amount" } }, columns).ok).toBe(false);
    expect(validateQuery({ filters: [], aggregate: { fn: "count", groupBy: "status" } }, columns).ok).toBe(true);
    expect(validateQuery("nope", columns).ok).toBe(false);
  });

  it("caps limit at 500", () => {
    const r = validateQuery({ filters: [], limit: 99999 }, columns);
    expect(r.ok && r.plan.limit).toBe(500);
  });
});

describe("validatePlan", () => {
  it("coerces set values and resolves labels", () => {
    const r = validatePlan({ kind: "update", where: { filters: [{ column: "Status", op: "eq", value: "unpaid" }], match: "all" }, set: { Amount: "$2,000", paid: "yes" } }, columns);
    expect(r).toMatchObject({ ok: true, plan: { kind: "update", set: { amount: 2000, paid: true } } });
  });

  it("rejects bad set values, empty set and unknown columns", () => {
    expect(validatePlan({ kind: "update", where: { filters: [] }, set: { amount: "lots" } }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "update", where: { filters: [] }, set: {} }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "update", where: { filters: [] }, set: { zzz: 1 } }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "update", where: { filters: [] }, set: { email: "not an email" } }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "truncate" }, columns).ok).toBe(false);
  });

  it("fills missing columns on insert and rejects empty or invalid rows", () => {
    const r = validatePlan({ kind: "insert", rows: [{ name: " Zed ", amount: "10" }] }, columns);
    expect(r.ok).toBe(true);
    if (r.ok && r.plan.kind === "insert") {
      expect(r.plan.rows[0]).toEqual({ name: "Zed", email: null, amount: 10, due: null, paid: null, status: null });
    }
    expect(validatePlan({ kind: "insert", rows: [{}] }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "insert", rows: [] }, columns).ok).toBe(false);
    const bad = validatePlan({ kind: "insert", rows: [{ name: "a" }, { amount: "x" }] }, columns);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain("Row 2");
  });

  it("caps inserts at 200 rows per action", () => {
    const rows200 = Array.from({ length: 200 }, (_, i) => ({ name: `n${i}` }));
    expect(validatePlan({ kind: "insert", rows: rows200 }, columns).ok).toBe(true);
    const over = validatePlan({ kind: "insert", rows: [...rows200, { name: "x" }] }, columns);
    expect(over.ok).toBe(false);
  });

  it("delete needs a where object", () => {
    expect(validatePlan({ kind: "delete" }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "delete", where: { filters: [{ column: "status", op: "eq", value: "Paid" }], match: "all" } }, columns).ok).toBe(true);
  });
});

describe("describe helpers", () => {
  it("summarises actions in plain language", () => {
    expect(describeAction({ kind: "update", where: where([]), set: { status: "Overdue" } }, 12, columns)).toBe('Update 12 rows: set Status to "Overdue"');
    expect(describeAction({ kind: "update", where: where([]), set: { status: "Paid", amount: 5 } }, 1, columns)).toBe('Update 1 row: set Status to "Paid" and Amount to 5');
    expect(describeAction({ kind: "delete", where: where([]) }, 3, columns)).toBe("Delete 3 rows");
    expect(describeAction({ kind: "insert", rows: [] }, 1, columns)).toBe("Add 1 new row");
  });

  it("describes filters", () => {
    expect(describeWhere(where([{ column: "status", op: "eq", value: "Unpaid" }, { column: "amount", op: "gt", value: 500 }]), columns)).toBe('Status is "Unpaid" and Amount is more than 500');
    expect(describeWhere(where([]), columns)).toBe("all rows");
  });
});

describe("grouping by month", () => {
  const dated = (i: number, due: string | null, amount: number): DataRow =>
    row(i, { name: `N${i}`, email: null, amount, due, paid: false, status: "Paid" });
  const data = [
    dated(1, "2026-03-05", 10),
    dated(2, "2026-01-20", 5),
    dated(3, "2026-03-28", 7),
    dated(4, null, 1),
    dated(5, "2025-12-31", 2),
  ];

  it("sums per month, oldest first, undated rows last", () => {
    const plan = validateQuery({ aggregate: { fn: "sum", column: "amount", groupBy: "due", bucket: "month" } }, columns);
    if (!plan.ok) throw new Error(plan.error);
    const result = runQuery(data, columns, plan.plan);
    if (result.kind !== "groups") throw new Error("expected groups");
    expect(result.groups).toEqual([
      { key: "2025-12", value: 2 },
      { key: "2026-01", value: 5 },
      { key: "2026-03", value: 17 },
      { key: null, value: 1 },
    ]);
    expect(result.groupColumn).toMatchObject({ label: "Due date", type: "date", bucket: "month" });
    expect(result.valueColumn).toMatchObject({ label: "Amount", type: "currency" });
    expect(result.fn).toBe("sum");
  });

  it("buckets by year", () => {
    const plan = validateQuery({ aggregate: { fn: "count", groupBy: "due", bucket: "year" } }, columns);
    if (!plan.ok) throw new Error(plan.error);
    const result = runQuery(data, columns, plan.plan);
    expect(result.kind === "groups" && result.groups.map((g) => g.key)).toEqual(["2025", "2026", null]);
  });

  it("keeps only the most recent buckets", () => {
    const many = Array.from({ length: MAX_DATE_BUCKETS + 10 }, (_, i) =>
      dated(i, `${2000 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`, 1),
    );
    const plan = validateQuery({ aggregate: { fn: "count", groupBy: "due", bucket: "month" } }, columns);
    if (!plan.ok) throw new Error(plan.error);
    const result = runQuery(many, columns, plan.plan);
    if (result.kind !== "groups") throw new Error("expected groups");
    expect(result.groups).toHaveLength(MAX_DATE_BUCKETS);
    expect(result.groups[result.groups.length - 1].key).toBe("2005-10");
  });

  it("rejects a bucket on a non-date column", () => {
    const plan = validateQuery({ aggregate: { fn: "count", groupBy: "status", bucket: "month" } }, columns);
    expect(plan.ok).toBe(false);
    expect(validateQuery({ aggregate: { fn: "count", groupBy: "due", bucket: "week" } }, columns).ok).toBe(false);
  });

  it("describes the grouped column on a plain group result", () => {
    const plan = validateQuery({ aggregate: { fn: "sum", column: "amount", groupBy: "status" } }, columns);
    if (!plan.ok) throw new Error(plan.error);
    const result = runQuery(rows, columns, plan.plan);
    expect(result.kind === "groups" && result.groupColumn?.label).toBe("Status");
  });

  it("records how rows were sorted", () => {
    const result = runQuery(rows, columns, { filters: [], match: "all", sort: { column: "amount", direction: "desc" }, limit: 2 });
    expect(result.kind === "rows" && result.sort).toEqual({ column: "amount", direction: "desc" });
  });
});

describe("normalizeKey", () => {
  it("is null for empty values", () => {
    for (const v of [null, undefined, "", "   ", "\t\n"]) expect(normalizeKey(v)).toBeNull();
    expect(normalizeKey(Number.NaN)).toBeNull();
  });

  it("trims, collapses spaces and ignores case", () => {
    expect(normalizeKey("  Ali   RAZA ")).toBe("ali raza");
    expect(normalizeKey("ALI@X.COM")).toBe(normalizeKey("ali@x.com"));
  });

  it("matches numbers with text that reads as the same number", () => {
    expect(normalizeKey(123)).toBe(normalizeKey("123"));
    expect(normalizeKey("00123")).toBe(normalizeKey(123));
    expect(normalizeKey("1,200")).toBe(normalizeKey(1200));
    expect(normalizeKey("1.50")).toBe(normalizeKey(1.5));
    expect(normalizeKey(-0)).toBe("0");
  });

  it("keeps long digit strings as text so no digits are lost", () => {
    const a = normalizeKey("12345678901234567890");
    const b = normalizeKey("12345678901234567891");
    expect(a).not.toBe(b);
  });

  it("does not treat other text as a number", () => {
    expect(normalizeKey("12a")).toBe("12a");
    expect(normalizeKey("1-2")).toBe("1-2");
    expect(normalizeKey(true)).toBe("true");
  });
});

describe("compare across sheets", () => {
  const custCols: Column[] = [
    { key: "name", label: "Customer", type: "text" },
    { key: "email", label: "Email", type: "email" },
    { key: "city", label: "City", type: "text" },
  ];
  const invCols: Column[] = [
    { key: "inv", label: "Invoice", type: "text" },
    { key: "customer_email", label: "Customer email", type: "text" },
  ];
  const cust = (i: number, email: CellValue, city = "Lahore") => row(i, { name: `C${i}`, email, city });
  const inv = (i: number, email: CellValue) => row(i, { inv: `I${i}`, customer_email: email });

  type CellValue = string | number | boolean | null;
  const other = { id: "11111111-1111-4111-8111-111111111111", name: "Invoices", columns: invCols };
  const plan = (mode: "missing_in_other" | "in_both" | "only_in_other", where?: Where) => ({
    kind: "compare" as const,
    mode,
    column: "email",
    other: { datasetId: other.id, column: "customer_email" },
    ...(where ? { where } : {}),
  });
  const run = (mine: DataRow[], theirs: DataRow[], p: ReturnType<typeof plan>) => {
    const r = runCompare(mine, custCols, theirs, other, p, "Customers");
    if (r.kind !== "compare") throw new Error("expected compare");
    return r;
  };

  const mine = [cust(1, "a@x.com"), cust(2, "B@X.com ", "Karachi"), cust(3, "c@x.com"), cust(4, null), cust(5, "a@x.com")];
  const theirs = [inv(1, " A@x.com"), inv(2, "b@x.com"), inv(3, "z@x.com"), inv(4, "z@x.com"), inv(5, "")];

  it("finds rows with no match, case-insensitively and with duplicates", () => {
    const r = run(mine, theirs, plan("missing_in_other"));
    expect(r.rows.map((x) => x.id)).toEqual([mine[2].id]);
    expect(r.total).toBe(1);
    expect(r.considered).toBe(4);
    expect(r.emptyKeys).toBe(1);
    expect(r.label).toContain("1 of 4 rows in Customers has no match in Invoices");
    expect(r.label).toContain("1 row with an empty value was skipped");
  });

  it("finds rows present in both, keeping duplicate rows from this sheet", () => {
    const r = run(mine, theirs, plan("in_both"));
    expect(r.rows.map((x) => x.position)).toEqual([1, 2, 5]);
    expect(r.label).toContain("3 of 4 rows in Customers also appear in Invoices");
  });

  it("counts values only in the other sheet, once each", () => {
    const r = run(mine, theirs, plan("only_in_other"));
    expect(r.total).toBe(1);
    expect(r.values).toEqual(["z@x.com"]);
    expect(r.considered).toBe(3);
    expect(r.emptyKeys).toBe(1);
    expect(r.rows).toEqual([]);
    expect(r.label).toContain("1 of 3 distinct values in Invoices doesn't appear in Customers");
  });

  it("says so when everything matches or nothing does", () => {
    expect(run([cust(1, "a@x.com")], theirs, plan("missing_in_other")).label).toContain("All 1 row in Customers have a match");
    expect(run([cust(1, "q@x.com")], theirs, plan("in_both")).label).toContain("None of the 1 row in Customers appear in Invoices");
    expect(run([cust(1, "a@x.com")], [inv(1, "a@x.com")], plan("only_in_other")).label).toContain("Every distinct value in Invoices");
  });

  it("handles empty sheets", () => {
    expect(run([], theirs, plan("missing_in_other")).label).toContain("no rows with a Email");
    const r = run(mine, [], plan("missing_in_other"));
    expect(r.total).toBe(4);
    expect(run(mine, [], plan("in_both")).total).toBe(0);
    expect(run([], [], plan("only_in_other")).total).toBe(0);
  });

  it("matches numeric ids stored as numbers with ids stored as text", () => {
    const numeric = [row(1, { name: "x", email: 1001, city: "" }), row(2, { name: "y", email: 1002, city: "" })];
    const text = [inv(1, "1001"), inv(2, "01001"), inv(3, " 1003 ")];
    const r = run(numeric, text, plan("missing_in_other"));
    expect(r.rows.map((x) => x.data.email)).toEqual([1002]);
    expect(run(numeric, text, plan("only_in_other")).values).toEqual(["1003"]);
  });

  it("narrows this sheet with a where and reports it", () => {
    const where = { filters: [{ column: "city", op: "eq" as const, value: "Karachi" }], match: "all" as const };
    const r = run(mine, theirs, plan("in_both", where));
    expect(r.considered).toBe(1);
    expect(r.total).toBe(1);
  });

  it("caps the rows returned and stays fast on large sheets", () => {
    const big = Array.from({ length: 30_000 }, (_, i) => cust(i, `u${i}@x.com`));
    const half = Array.from({ length: 15_000 }, (_, i) => inv(i, `U${i * 2}@X.com`));
    const started = Date.now();
    const r = run(big, half, plan("missing_in_other"));
    expect(Date.now() - started).toBeLessThan(2000);
    expect(r.total).toBe(15_000);
    expect(r.rows.length).toBeLessThanOrEqual(500);
    const only = run(big, half, plan("only_in_other"));
    expect(only.total).toBe(0);
  });

  it("lists at most a handful of values for only_in_other", () => {
    const many = Array.from({ length: MAX_COMPARE_VALUES + 15 }, (_, i) => inv(i, `n${i}@x.com`));
    const r = run([], many, plan("only_in_other"));
    expect(r.total).toBe(MAX_COMPARE_VALUES + 15);
    expect(r.values).toHaveLength(MAX_COMPARE_VALUES);
  });

  describe("validateCompare", () => {
    const good = { kind: "compare", mode: "missing_in_other", column: "Email", other: { datasetId: other.id, column: "customer_email" } };

    it("accepts a plan for a selected sheet and resolves columns by label", () => {
      const r = validateCompare(good, custCols, [other]);
      expect(r.ok && r.plan).toEqual({
        kind: "compare",
        mode: "missing_in_other",
        column: "email",
        other: { datasetId: other.id, column: "customer_email" },
      });
    });

    it("finds the sheet by name too", () => {
      const r = validateCompare({ ...good, other: { datasetId: "invoices", column: "Customer email" } }, custCols, [other]);
      expect(r.ok && r.plan.other.datasetId).toBe(other.id);
    });

    it("rejects a sheet that was not selected", () => {
      const r = validateCompare({ ...good, other: { datasetId: "22222222-2222-4222-8222-222222222222", column: "x" } }, custCols, [other]);
      expect(r.ok).toBe(false);
      expect(validateCompare(good, custCols, []).ok).toBe(false);
    });

    it("rejects unknown modes and columns", () => {
      expect(validateCompare({ ...good, mode: "everything" }, custCols, [other]).ok).toBe(false);
      expect(validateCompare({ ...good, column: "nope" }, custCols, [other]).ok).toBe(false);
      expect(validateCompare({ ...good, other: { datasetId: other.id, column: "nope" } }, custCols, [other]).ok).toBe(false);
      expect(validateCompare("x", custCols, [other]).ok).toBe(false);
    });

    it("validates the optional where against this sheet", () => {
      const bad = validateCompare({ ...good, where: { filters: [{ column: "nope", op: "eq", value: 1 }] } }, custCols, [other]);
      expect(bad.ok).toBe(false);
      const ok = validateCompare({ ...good, where: { filters: [{ column: "city", op: "eq", value: "Lahore" }], match: "all" } }, custCols, [other]);
      expect(ok.ok && ok.plan.where?.filters).toHaveLength(1);
    });
  });
});

describe("rename_column", () => {
  it("renames by key or label and keeps the key", () => {
    const r = validatePlan({ kind: "rename_column", column: "Status", label: "  Stage " }, columns);
    expect(r).toEqual({ ok: true, plan: { kind: "rename_column", column: "status", label: "Stage" } });
    if (!r.ok) throw new Error("plan should be valid");
    expect(describeAction(r.plan, 5, columns)).toBe('Rename the "Status" column to "Stage"');
  });

  it("refuses a clashing, unchanged or empty name", () => {
    expect(validatePlan({ kind: "rename_column", column: "status", label: "name" }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "rename_column", column: "status", label: "Status" }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "rename_column", column: "status", label: "  " }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "rename_column", column: "nope", label: "X" }, columns).ok).toBe(false);
  });
});

describe("copy rows from another sheet", () => {
  const tasks: Column[] = [
    { key: "task", label: "Task", type: "text" },
    { key: "owner", label: "Owner", type: "email" },
    { key: "due", label: "Due date", type: "date" },
  ];
  const customers: Column[] = [
    { key: "name", label: "Name", type: "text" },
    { key: "email", label: "Email", type: "email" },
    { key: "due", label: "Due", type: "date" },
    { key: "amount", label: "Amount", type: "currency" },
  ];
  const other = { id: "11111111-1111-4111-8111-111111111111", name: "Customers", columns: customers };
  const src: DataRow[] = [
    row(1, { name: "Ayesha", email: "a@x.com", due: "2026-12-03", amount: 13500 }),
    row(2, { name: "Bilal", email: "not an email", due: "2026-12-20", amount: 14000 }),
  ];

  it("validates the mapping against both sheets", () => {
    const ok = validateCopy({ kind: "copy_rows", from: { datasetId: other.id }, mapping: [{ from: "name", to: "task" }] }, tasks, [other]);
    expect(ok.ok).toBe(true);
    expect(validateCopy({ kind: "copy_rows", from: { datasetId: other.id }, mapping: [{ from: "zzz", to: "task" }] }, tasks, [other]).ok).toBe(false);
    expect(validateCopy({ kind: "copy_rows", from: { datasetId: other.id }, mapping: [{ from: "name", to: "zzz" }] }, tasks, [other]).ok).toBe(false);
    expect(
      validateCopy({ kind: "copy_rows", from: { datasetId: other.id }, mapping: [{ from: "name", to: "task" }, { from: "email", to: "task" }] }, tasks, [other]).ok,
    ).toBe(false);
    expect(validateCopy({ kind: "copy_rows", from: { datasetId: "x" }, mapping: [{ from: "name", to: "task" }] }, tasks, [other]).ok).toBe(false);
    expect(validateCopy({ kind: "copy_rows", from: { datasetId: other.id }, mapping: [] }, tasks, []).ok).toBe(false);
  });

  it("copies real values, reports what was left out and what did not fit", () => {
    const checked = validateCopy(
      { kind: "copy_rows", from: { datasetId: other.id }, mapping: [{ from: "name", to: "task" }, { from: "email", to: "owner" }, { from: "due", to: "due" }] },
      tasks,
      [other],
    );
    if (!checked.ok) throw new Error("plan should be valid");
    const out = buildCopiedRows(src, other, tasks, checked.plan);
    expect(out.rows).toEqual([
      { task: "Ayesha", owner: "a@x.com", due: "2026-12-03" },
      { task: "Bilal", owner: null, due: "2026-12-20" },
    ]);
    expect(out.leftOut.map((c) => c.key)).toEqual(["amount"]);
    expect(out.unconvertible).toBe(1);
    expect(out.matched).toBe(2);
  });
});

describe("an update or delete must name its rows", () => {
  it("rejects an empty filter list", () => {
    expect(validatePlan({ kind: "delete", where: { filters: [] } }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "delete", where: {} }, columns).ok).toBe(false);
    expect(validatePlan({ kind: "update", where: { filters: [], match: "all" }, set: { status: "Paid" } }, columns).ok).toBe(false);
  });

  it("accepts it only when the plan says all rows on purpose, and keeps that on a second validation", () => {
    const first = validatePlan({ kind: "delete", where: { filters: [], all: true } }, columns);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(validatePlan(first.plan, columns).ok).toBe(true);
    expect(validatePlan({ kind: "delete", where: { filters: [], all: "yes" } }, columns).ok).toBe(false);
  });

  it("still accepts a plan with a filter or a row id", () => {
    expect(validatePlan({ kind: "delete", where: { filters: [{ column: "status", op: "eq", value: "Paid" }] } }, columns).ok).toBe(true);
    expect(validatePlan({ kind: "delete", where: { filters: [{ column: ROW_ID_COLUMN, op: "in", value: ["a"] }] } }, columns).ok).toBe(true);
  });
});

describe("rows left out of a calculation", () => {
  it("counts matching rows whose value is not a number, for a total and for groups", () => {
    const total = runQuery(rows, columns, { ...where([{ column: "status", op: "eq", value: "Unpaid" }]), aggregate: { fn: "sum", column: "amount" } });
    expect(total).toMatchObject({ kind: "value", value: 300.5, skipped: 1 });
    const grouped = runQuery(rows, columns, { ...where([]), aggregate: { fn: "sum", column: "amount", groupBy: "status" } });
    expect(grouped).toMatchObject({ kind: "groups", skipped: 1 });
  });

  it("does not report empty cells or a count", () => {
    expect(runQuery(rows, columns, { ...where([]), aggregate: { fn: "count", column: "amount" } })).not.toHaveProperty("skipped");
    const noText = runQuery(rows.slice(0, 4), columns, { ...where([]), aggregate: { fn: "sum", column: "amount" } });
    expect(noText).not.toHaveProperty("skipped");
  });
});
