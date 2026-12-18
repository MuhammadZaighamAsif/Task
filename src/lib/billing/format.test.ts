import { describe, expect, it } from "vitest";
import { formatDate, formatMajorMoney, formatMoney, intervalAdjective, intervalSuffix, safeExternalUrl, toDate } from "./format";

describe("formatMoney", () => {
  it("formats minor units as currency", () => {
    expect(formatMoney(6400, "usd")).toBe("$64.00");
    expect(formatMoney(799, "USD")).toBe("$7.99");
    expect(formatMoney(0, "usd")).toBe("$0.00");
  });

  it("trims zero decimals on request, but not for fractional amounts", () => {
    expect(formatMoney(6400, "usd", { trimZeroDecimals: true })).toBe("$64");
    expect(formatMoney(533, "usd", { trimZeroDecimals: true })).toBe("$5.33");
  });

  it("respects zero-decimal currencies", () => {
    expect(formatMoney(500, "jpy")).toBe("\u00A5500");
  });

  it("falls back for invalid currency codes", () => {
    expect(formatMoney(1234, "not-a-code")).toBe("12.34 NOT-A-CODE");
  });
});

describe("formatMajorMoney", () => {
  it("formats whole-unit prices", () => {
    expect(formatMajorMoney(8)).toBe("$8");
    expect(formatMajorMoney(64 / 12)).toBe("$5.33");
  });
});

describe("formatDate / toDate", () => {
  it("formats ISO strings in UTC", () => {
    expect(formatDate("2027-03-04T23:30:00.000Z")).toBe("Mar 4, 2027");
  });

  it("formats unix seconds", () => {
    expect(formatDate(1_800_000_000, { unit: "s" })).toBe("Jan 15, 2027");
  });

  it("can omit the year", () => {
    expect(formatDate("2027-03-04T00:00:00.000Z", { withYear: false })).toBe("Mar 4");
  });

  it("returns an em dash for missing or invalid values", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined)).toBe("—");
    expect(formatDate("not a date")).toBe("—");
    expect(toDate("")).toBeNull();
  });
});

describe("interval helpers", () => {
  it("labels intervals", () => {
    expect(intervalAdjective("month")).toBe("Monthly");
    expect(intervalAdjective("year")).toBe("Yearly");
    expect(intervalAdjective(null)).toBe("—");
    expect(intervalSuffix("year")).toBe("/ year");
    expect(intervalSuffix(undefined)).toBe("");
  });
});

describe("safeExternalUrl", () => {
  it("only allows https URLs", () => {
    expect(safeExternalUrl("https://invoice.stripe.com/i/acct_1/test_abc")).toBe("https://invoice.stripe.com/i/acct_1/test_abc");
    expect(safeExternalUrl("http://example.com")).toBeNull();
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("/relative")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl(42)).toBeNull();
  });
});
