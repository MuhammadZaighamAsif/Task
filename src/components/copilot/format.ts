import type { CellValue, ColumnType } from "@/lib/data/types";

const NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const MONEY = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONEY_BY_CODE = new Map<string, Intl.NumberFormat>();

/** An amount with its currency symbol when the column's currency is known, else a plain amount. */
function money(value: number, currency?: string): string {
  if (!currency) return MONEY.format(value);
  let fmt = MONEY_BY_CODE.get(currency);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 });
    } catch {
      return MONEY.format(value);
    }
    MONEY_BY_CODE.set(currency, fmt);
  }
  return fmt.format(value);
}
const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

/** Display text for a cell. Dates are stored as ISO strings and shown for people. */
export function formatCell(value: CellValue | undefined, type: ColumnType, currency?: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return type === "currency" ? money(value, currency) : NUMBER.format(value);
  if (type === "date" && ISO_DATE.test(value)) {
    const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
    if (!Number.isNaN(date.getTime())) return DATE.format(date);
  }
  return value;
}

/** "1 row" / "12 rows". */
export function rowsLabel(count: number): string {
  return `${NUMBER.format(count)} ${count === 1 ? "row" : "rows"}`;
}
