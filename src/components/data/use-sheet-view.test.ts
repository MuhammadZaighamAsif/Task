import { describe, expect, it } from "vitest";
import { clampWidth, MAX_COLUMN_WIDTH, MIN_COLUMN_WIDTH, parseWidths } from "./use-sheet-view";

describe("clampWidth", () => {
  it("keeps widths inside the allowed range", () => {
    expect(clampWidth(10)).toBe(MIN_COLUMN_WIDTH);
    expect(clampWidth(5000)).toBe(MAX_COLUMN_WIDTH);
    expect(clampWidth(200.4)).toBe(200);
  });
});

describe("parseWidths", () => {
  it("reads saved widths and clamps them", () => {
    expect(parseWidths('{"a":200,"b":1}')).toEqual({ a: 200, b: MIN_COLUMN_WIDTH });
  });
  it("ignores bad data", () => {
    expect(parseWidths("")).toEqual({});
    expect(parseWidths("not json")).toEqual({});
    expect(parseWidths("[1,2]")).toEqual({});
    expect(parseWidths('{"a":"wide","b":null}')).toEqual({});
  });
});
