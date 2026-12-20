import { describe, expect, it } from "vitest";
import type { Column } from "@/lib/data/types";
import { buildWhere, chipToFilter, defaultOp, describeChip, filterToChip, operatorsFor, opLabel, whereToChips, type FilterChip } from "./filters";

const columns: Column[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "amount", label: "Amount", type: "currency" },
  { key: "due", label: "Due date", type: "date" },
  { key: "paid", label: "Paid", type: "boolean" },
];
const chip = (column: string, op: FilterChip["op"], value = ""): FilterChip => ({ id: `${column}-${op}`, column, op, value });

describe("operatorsFor", () => {
  it("offers type-appropriate operators", () => {
    expect(operatorsFor("text")).toContain("contains");
    expect(operatorsFor("text")).not.toContain("gt");
    expect(operatorsFor("currency")).toContain("gte");
    expect(operatorsFor("currency")).not.toContain("contains");
    expect(operatorsFor("boolean")).toEqual(["eq", "is_empty", "not_empty"]);
  });
  it("words date comparisons naturally", () => {
    expect(opLabel("gt", "date")).toBe("is after");
    expect(opLabel("gt", "number")).toBe("is greater than");
    expect(defaultOp("text")).toBe("contains");
    expect(defaultOp("date")).toBe("eq");
  });
});

describe("chipToFilter", () => {
  it("coerces values to the column type", () => {
    expect(chipToFilter(chip("amount", "gt", "$1,000"), columns)).toEqual({ column: "amount", op: "gt", value: 1000 });
    expect(chipToFilter(chip("paid", "eq", "no"), columns)).toEqual({ column: "paid", op: "eq", value: false });
    expect(chipToFilter(chip("name", "contains", " Ann "), columns)).toEqual({ column: "name", op: "contains", value: "Ann" });
    expect(chipToFilter(chip("due", "lt", "2026-05-01"), columns)).toEqual({ column: "due", op: "lt", value: "2026-05-01" });
  });
  it("omits the value for empty checks", () => {
    expect(chipToFilter(chip("name", "is_empty"), columns)).toEqual({ column: "name", op: "is_empty" });
  });
  it("rejects incomplete or invalid chips", () => {
    expect(chipToFilter(chip("amount", "gt", ""), columns)).toBeNull();
    expect(chipToFilter(chip("amount", "gt", "lots"), columns)).toBeNull();
    expect(chipToFilter(chip("missing", "eq", "x"), columns)).toBeNull();
    expect(chipToFilter(chip("name", "gt", "x"), columns)).toBeNull();
  });
});

describe("buildWhere", () => {
  it("is null with nothing to filter", () => {
    expect(buildWhere([], "all", columns)).toBeNull();
    expect(buildWhere([chip("amount", "gt", "")], "all", columns)).toBeNull();
  });
  it("combines valid chips and keeps the match mode", () => {
    const where = buildWhere([chip("name", "contains", "a"), chip("amount", "gt", "5"), chip("amount", "lt", "")], "any", columns);
    expect(where).toEqual({
      match: "any",
      filters: [
        { column: "name", op: "contains", value: "a" },
        { column: "amount", op: "gt", value: 5 },
      ],
    });
  });
});

describe("describeChip", () => {
  it("reads like a sentence", () => {
    expect(describeChip(chip("name", "eq", "Ann"), columns)).toBe('Name is "Ann"');
    expect(describeChip(chip("amount", "gte", "10"), columns)).toBe("Amount is at least 10");
    expect(describeChip(chip("paid", "eq", "yes"), columns)).toBe("Paid is Yes");
    expect(describeChip(chip("name", "is_empty"), columns)).toBe("Name is empty");
    expect(describeChip(chip("due", "gt", "2026-01-01"), columns)).toBe("Due date is after 2026-01-01");
  });
});

describe("showing an answer's filters in the table", () => {
  it("turns each kind of filter into a chip that reads back as the same filter", () => {
    const filters = [
      { column: "name", op: "contains", value: "ali" },
      { column: "amount", op: "gte", value: 500 },
      { column: "due", op: "lt", value: "2026-02-01" },
      { column: "paid", op: "eq", value: false },
      { column: "name", op: "is_empty" },
    ] as const;
    for (const filter of filters) {
      const made = filterToChip({ ...filter }, columns);
      expect(made, JSON.stringify(filter)).not.toBeNull();
      expect(chipToFilter(made as FilterChip, columns)).toEqual(filter);
    }
  });

  it("gives up on filters the table cannot show, so no button is offered", () => {
    expect(filterToChip({ column: "name", op: "in", value: ["a", "b"] }, columns)).toBeNull();
    expect(filterToChip({ column: "amount", op: "contains", value: "5" }, columns)).toBeNull();
    expect(filterToChip({ column: "gone", op: "eq", value: 1 }, columns)).toBeNull();
    expect(filterToChip({ column: "due", op: "eq", value: "not a date" }, columns)).toBeNull();
    expect(whereToChips({ filters: [{ column: "name", op: "contains", value: "a" }, { column: "name", op: "in", value: ["x"] }], match: "all" }, columns)).toBeNull();
  });

  it("keeps every filter and gives each chip its own id", () => {
    const chips = whereToChips({ filters: [{ column: "paid", op: "eq", value: true }, { column: "amount", op: "gt", value: 10 }], match: "any" }, columns);
    expect(chips).toHaveLength(2);
    expect(new Set(chips?.map((c) => c.id)).size).toBe(2);
  });
});
