import { describe, expect, it } from "vitest";
import { firstName, formatDate, usagePercent } from "./format";

describe("formatDate", () => {
  it("formats ISO timestamps in UTC", () => {
    expect(formatDate("2027-01-05T00:00:00Z")).toBe("Jan 5, 2027");
  });
  it("returns null for missing or invalid input", () => {
    expect(formatDate(null)).toBeNull();
    expect(formatDate("nope")).toBeNull();
  });
});

describe("usagePercent", () => {
  it("clamps and rounds", () => {
    expect(usagePercent(12, 15)).toBe(80);
    expect(usagePercent(20, 15)).toBe(100);
    expect(usagePercent(1, 0)).toBe(0);
    expect(usagePercent(-1, 10)).toBe(0);
  });
});

describe("firstName", () => {
  it("returns the first word", () => {
    expect(firstName("Ada Lovelace")).toBe("Ada");
    expect(firstName("  Ada ")).toBe("Ada");
    expect(firstName("")).toBeNull();
    expect(firstName(null)).toBeNull();
  });
});
