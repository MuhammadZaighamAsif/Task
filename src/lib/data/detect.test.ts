import { describe, expect, it } from "vitest";
import {
  buildColumnDefs,
  coerceValue,
  detectColumns,
  detectDateOrder,
  inferColumnType,
  parseDateText,
  parseNumeric,
  parseValue,
  slugifyKey,
} from "./detect";

describe("column keys", () => {
  it("makes snake_case keys and keeps the original label", () => {
    expect(buildColumnDefs(["Due Date (UTC)", "E-mail"])).toEqual([
      { key: "due_date_utc", label: "Due Date (UTC)" },
      { key: "e_mail", label: "E-mail" },
    ]);
  });

  it("dedupes keys as name, name_2, name_3 and disambiguates labels", () => {
    const defs = buildColumnDefs(["Name", "name", "NAME"]);
    expect(defs.map((d) => d.key)).toEqual(["name", "name_2", "name_3"]);
    expect(defs.map((d) => d.label)).toEqual(["Name", "name (2)", "NAME (3)"]);
  });

  it("does not collide a generated suffix with a real column", () => {
    const defs = buildColumnDefs(["a", "a", "a 2"]);
    expect(new Set(defs.map((d) => d.key)).size).toBe(3);
  });

  it("names empty headers Column N", () => {
    expect(buildColumnDefs(["", "  "])).toEqual([
      { key: "column_1", label: "Column 1" },
      { key: "column_2", label: "Column 2" },
    ]);
  });

  it("keeps non-latin letters and strips accents", () => {
    expect(slugifyKey("Café Total")).toBe("cafe_total");
    expect(slugifyKey("نام")).toBe("نام");
    expect(slugifyKey("___")).toBe("");
  });
});

describe("parseNumeric", () => {
  it("handles thousand separators, symbols and negatives", () => {
    expect(parseNumeric("1,234.50")?.value).toBe(1234.5);
    expect(parseNumeric("$1,200")).toMatchObject({ value: 1200, symbol: true });
    expect(parseNumeric("Rs. 5,000")).toMatchObject({ value: 5000, symbol: true });
    expect(parseNumeric("PKR 750")).toMatchObject({ value: 750, symbol: true });
    expect(parseNumeric("5,000 PKR")).toMatchObject({ value: 5000, symbol: true });
    expect(parseNumeric("£12.5")?.value).toBe(12.5);
    expect(parseNumeric("(300.00)")?.value).toBe(-300);
    expect(parseNumeric("-$45")?.value).toBe(-45);
    expect(parseNumeric("$-45")?.value).toBe(-45);
  });

  it("reads South Asian digit grouping (lakh and crore) and rejects odd groupings", () => {
    expect(parseNumeric("1,23,456")?.value).toBe(123456);
    expect(parseNumeric("12,34,567.50")?.value).toBe(1234567.5);
    expect(parseNumeric("1,23,45,678")?.value).toBe(12345678);
    expect(parseNumeric("Rs. 10,00,000")).toMatchObject({ value: 1000000, symbol: true });
    expect(parseNumeric("(1,50,000)")?.value).toBe(-150000);
    // Not a valid grouping in either style, so it stays text.
    expect(parseNumeric("12,34")).toBeNull();
    expect(parseNumeric("1,2345,678")).toBeNull();
    expect(parseNumeric("1,234,56,789")).toBeNull();
    expect(parseNumeric("123,45,678")).toBeNull();
  });

  it("rejects text and malformed numbers", () => {
    for (const bad of ["12 apples", "1e5", "1,5", "abc", "", "--5"]) expect(parseNumeric(bad)).toBeNull();
  });

  it("flags leading zeros", () => {
    expect(parseNumeric("007")?.leadingZero).toBe(true);
    expect(parseNumeric("0.5")?.leadingZero).toBe(false);
  });
});

describe("parseDateText", () => {
  it("parses ISO and ISO with midnight time", () => {
    expect(parseDateText("2025-03-07")).toBe("2025-03-07");
    expect(parseDateText("2025-03-07T00:00:00.000Z")).toBe("2025-03-07");
    expect(parseDateText("2025/3/7")).toBe("2025-03-07");
  });

  it("resolves unambiguous d/m/yyyy and m/d/yyyy", () => {
    expect(parseDateText("25/12/2025")).toBe("2025-12-25");
    expect(parseDateText("12/25/2025")).toBe("2025-12-25");
  });

  it("uses the given order only when ambiguous", () => {
    expect(parseDateText("03/04/2025", "dmy")).toBe("2025-04-03");
    expect(parseDateText("03/04/2025", "mdy")).toBe("2025-03-04");
  });

  it("parses month names and two-digit years", () => {
    expect(parseDateText("5 Jan 2025")).toBe("2025-01-05");
    expect(parseDateText("January 5, 2025")).toBe("2025-01-05");
    expect(parseDateText("5-Mar-25")).toBe("2025-03-05");
    expect(parseDateText("1/2/99", "dmy")).toBe("1999-02-01");
  });

  it("rejects impossible dates, times and text", () => {
    for (const bad of ["2025-02-30", "31/04/2025", "13/13/2025", "2025-03-07T14:30:00", "soon", "", "2025"]) {
      expect(parseDateText(bad)).toBeNull();
    }
  });

  it("detects the day/month order from evidence", () => {
    expect(detectDateOrder(["25/12/2025", "01/02/2025"])).toBe("dmy");
    expect(detectDateOrder(["12/25/2025", "01/02/2025"])).toBe("mdy");
    expect(detectDateOrder(["01/02/2025"])).toBe("dmy");
  });
});

describe("inferColumnType", () => {
  it("detects emails (with 80% tolerance)", () => {
    expect(inferColumnType("Email", ["a@b.com", "c@d.org", "e@f.io", "g@h.co", "oops"])).toBe("email");
    expect(inferColumnType("Email", ["a@b.com", "oops", "x"])).toBe("text");
  });

  it("detects urls, booleans and dates", () => {
    expect(inferColumnType("Site", ["https://a.com", "www.b.com"])).toBe("url");
    expect(inferColumnType("Active", ["Yes", "no", "Y", "N", "TRUE"])).toBe("boolean");
    expect(inferColumnType("Active", [true, false, true])).toBe("boolean");
    expect(inferColumnType("When", ["2025-01-05", "2025-02-10", ""])).toBe("date");
    expect(inferColumnType("When", ["25/12/2025", "01/02/2025"])).toBe("date");
  });

  it("detects phones but not plain numbers or IDs without a hint", () => {
    expect(inferColumnType("Contact", ["+92 300 1234567", "0300-1234567", "(021) 3456-789"])).toBe("phone");
    expect(inferColumnType("Phone", [3001234567, 3211234567])).toBe("phone");
    expect(inferColumnType("Mobile", ["03001234567", "03211234567"])).toBe("phone");
    expect(inferColumnType("Order no", [1234567, 7654321])).toBe("number");
  });

  it("detects currency by symbol or by header hint, number otherwise", () => {
    expect(inferColumnType("Amount", ["$1,200.00", "$300", "$45.5"])).toBe("currency");
    expect(inferColumnType("Fee", ["Rs 500", "Rs 1,500"])).toBe("currency");
    expect(inferColumnType("Price", [10, 20.5, 30])).toBe("currency");
    expect(inferColumnType("Total", ["1,000", "2,000"])).toBe("currency");
    expect(inferColumnType("Stock", [10, 20, 30])).toBe("number");
    expect(inferColumnType("Total qty", [10, 20, 30])).toBe("number");
    expect(inferColumnType("Score", ["1,200", "3", "4.5"])).toBe("number");
  });

  it("keeps zero-padded codes as text", () => {
    expect(inferColumnType("Zip", ["00123", "00456", "01234"])).toBe("text");
  });

  it("falls back to text for empty and mixed columns", () => {
    expect(inferColumnType("Notes", [])).toBe("text");
    expect(inferColumnType("Notes", ["", null, "  "])).toBe("text");
    expect(inferColumnType("Mixed", ["a", 1, "b", 2])).toBe("text");
  });
});

describe("coercion", () => {
  it("trims text and turns empty into null", () => {
    expect(coerceValue("  hi  ", "text")).toBe("hi");
    expect(coerceValue("   ", "text")).toBeNull();
    expect(coerceValue(undefined, "number")).toBeNull();
  });

  it("converts to the column type", () => {
    expect(coerceValue("$1,200.50", "currency")).toBe(1200.5);
    expect(coerceValue("12", "number")).toBe(12);
    expect(coerceValue("5/1/2025", "date")).toBe("2025-01-05");
    expect(coerceValue("5/1/2025", "date", { dateOrder: "mdy" })).toBe("2025-05-01");
    expect(coerceValue("yes", "boolean")).toBe(true);
    expect(coerceValue("N", "boolean")).toBe(false);
    expect(coerceValue(3001234567, "phone")).toBe("3001234567");
  });

  it("keeps the original text when coercion fails (no data loss)", () => {
    expect(coerceValue(" N/A ", "number")).toBe("N/A");
    expect(coerceValue("soon", "date")).toBe("soon");
    expect(coerceValue("not-an-email", "email")).toBe("not-an-email");
  });

  it("strict parsing reports misfits", () => {
    expect(parseValue("abc", "number")).toEqual({ ok: false });
    expect(parseValue("", "number")).toEqual({ ok: true, value: null });
    expect(parseValue("a@b.co", "email")).toEqual({ ok: true, value: "a@b.co" });
    expect(parseValue({}, "text")).toEqual({ ok: false });
  });
});

describe("detectColumns", () => {
  it("produces typed columns and clean rows", () => {
    const { columns, rows } = detectColumns(
      ["Name", "Email", "Amount", "Due"],
      [
        ["Ali", "ali@x.com", "$1,200", "2025-01-05"],
        ["Sara ", "sara@x.com", "$300", "2025-02-05"],
        [null, null, null, null],
        ["Zed", "zed@x.com", "$50", "2025-03-01"],
        ["Mia", "mia@x.com", "$75", "2025-03-02"],
        ["Omar", "omar@x.com", "N/A", "2025-03-05"],
      ],
    );
    expect(columns.map((c) => c.type)).toEqual(["text", "email", "currency", "date"]);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual({ name: "Ali", email: "ali@x.com", amount: 1200, due: "2025-01-05" });
    expect(rows[1].name).toBe("Sara");
    expect(rows[4].amount).toBe("N/A"); // kept, not lost
  });
});

describe("currency codes", () => {
  it("reads the currency from the header, then from the cell symbols", async () => {
    const { currencyCodeFromText, detectCurrencyCode } = await import("./detect");
    expect(currencyCodeFromText("Amount (PKR)")).toBe("PKR");
    expect(currencyCodeFromText("Rs 12,500")).toBe("PKR");
    expect(currencyCodeFromText("Rs. 800")).toBe("PKR");
    expect(currencyCodeFromText("$1,200")).toBe("USD");
    expect(currencyCodeFromText("€45")).toBe("EUR");
    expect(currencyCodeFromText("£9.99")).toBe("GBP");
    expect(currencyCodeFromText("AED 300")).toBe("AED");
    expect(currencyCodeFromText("Total")).toBeUndefined();
    // "Rs" inside a word must not count ("Hours" has no currency)
    expect(currencyCodeFromText("Hours worked")).toBeUndefined();
    // the header wins over the cells
    expect(detectCurrencyCode("Amount (PKR)", ["$5", "$6"])).toBe("PKR");
    // otherwise the most common symbol wins
    expect(detectCurrencyCode("Price", ["$5", "$6", "€7"])).toBe("USD");
    expect(detectCurrencyCode("Price", [5, 6])).toBeUndefined();
  });

  it("stores the detected currency on currency columns only", async () => {
    const { detectColumns } = await import("./detect");
    const sheet = detectColumns(
      ["Item", "Amount (PKR)", "Qty"],
      [
        ["Pens", "Rs 1,200", 3],
        ["Ink", "Rs 800", 2],
        ["Paper", "Rs 4,500", 10],
      ],
    );
    const byKey = Object.fromEntries(sheet.columns.map((c) => [c.key, c]));
    expect(byKey.amount_pkr).toMatchObject({ type: "currency", currency: "PKR" });
    expect(byKey.qty.currency).toBeUndefined();
    expect(byKey.item.currency).toBeUndefined();
    expect(sheet.rows[0].amount_pkr).toBe(1200);
  });
});

describe("dates written with slashes", () => {
  it("says day-first was assumed only when nothing in the column settles it", () => {
    const ambiguous = detectColumns(["Due"], [["05/03/2026"], ["06/03/2026"], ["07/03/2026"]]);
    expect(ambiguous.assumedDayFirst).toEqual(["Due"]);
    const settled = detectColumns(["Due"], [["05/03/2026"], ["13/03/2026"], ["07/03/2026"]]);
    expect(settled.assumedDayFirst).toEqual([]);
    const iso = detectColumns(["Due"], [["2026-03-05"], ["2026-03-06"], ["2026-03-07"]]);
    expect(iso.assumedDayFirst).toEqual([]);
  });
});
