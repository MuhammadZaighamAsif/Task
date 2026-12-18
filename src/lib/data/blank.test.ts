import { describe, expect, it } from "vitest";
import { BLANK_PRESETS, blankSheetSchema, buildBlankColumns, uniqueColumnKey } from "./blank";

describe("buildBlankColumns", () => {
  it("makes unique keys and drops empty labels", () => {
    const columns = buildBlankColumns([
      { label: "Due Date", type: "date" },
      { label: "  ", type: "text" },
      { label: "Due date", type: "text" },
    ]);
    expect(columns.map((c) => c.key)).toEqual(["due_date", "due_date_2"]);
    expect(columns.map((c) => c.label)).toEqual(["Due Date", "Due date (2)"]);
    expect(columns[0].type).toBe("date");
  });

  it("every preset builds distinct keys", () => {
    for (const preset of BLANK_PRESETS) {
      const keys = buildBlankColumns(preset.columns).map((c) => c.key);
      expect(keys.length).toBe(preset.columns.length);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe("blankSheetSchema", () => {
  it("accepts a name with columns", () => {
    expect(blankSheetSchema.safeParse({ name: " Pets ", columns: [{ label: "Name", type: "text" }] }).success).toBe(true);
  });
  it("rejects a missing name, no columns and unknown types", () => {
    expect(blankSheetSchema.safeParse({ name: " ", columns: [{ label: "A", type: "text" }] }).success).toBe(false);
    expect(blankSheetSchema.safeParse({ name: "X", columns: [] }).success).toBe(false);
    expect(blankSheetSchema.safeParse({ name: "X", columns: [{ label: "A", type: "money" }] }).success).toBe(false);
  });
});

describe("uniqueColumnKey", () => {
  it("slugs the label and avoids taken keys", () => {
    expect(uniqueColumnKey("Due Date", [])).toBe("due_date");
    expect(uniqueColumnKey("Due Date", ["due_date"])).toBe("due_date_2");
    expect(uniqueColumnKey("Due Date", ["due_date", "due_date_2"])).toBe("due_date_3");
    expect(uniqueColumnKey("???", ["a", "b"])).toBe("column_3");
  });
});
