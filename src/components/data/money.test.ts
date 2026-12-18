import { describe, expect, it } from "vitest";
import { formatCell as rawFormatCell, formatMoney as rawFormatMoney } from "./format";

// Intl joins a currency code and the number with a non-breaking space (so they never wrap apart).
// Normalise it so the expectations below read naturally.
const plain = (text: string) => text.replace(/ /g, " ");
const formatMoney = (n: number, currency?: string) => plain(rawFormatMoney(n, currency));
const formatCell = (...args: Parameters<typeof rawFormatCell>) => plain(rawFormatCell(...args));

describe("formatMoney", () => {
  it("uses the column's own currency", () => {
    expect(formatMoney(12500, "PKR")).toBe("PKR 12,500");
    // display must never round a value
    expect(formatMoney(1250.75, "PKR")).toBe("PKR 1,250.75");
    expect(formatMoney(12500, "USD")).toBe("$12,500.00");
    expect(formatMoney(9.5, "EUR")).toBe("€9.50");
  });

  it("shows a plain amount instead of guessing when the currency is unknown", () => {
    expect(formatMoney(12500)).toBe("12,500.00");
    expect(formatMoney(12500, "NOPE")).toBe("12,500.00");
  });

  it("is used for currency cells and ignored for other types", () => {
    expect(formatCell(1200, "currency", "PKR")).toBe("PKR 1,200");
    expect(formatCell(1200, "currency")).toBe("1,200.00");
    expect(formatCell(1200, "number", "PKR")).toBe("1,200");
    expect(formatCell("abc", "currency", "PKR")).toBe("abc");
  });
});
