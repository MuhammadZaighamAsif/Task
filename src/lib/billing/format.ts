/**
 * Pure display helpers for money and dates. No Stripe or server imports, so
 * they are safe in both Server and Client Components and trivial to test.
 */

const DEFAULT_LOCALE = "en-US";

function fractionDigits(currency: string, locale: string): number {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/**
 * Format an amount in the currency's minor unit (cents) as money, e.g.
 * `formatMoney(6400, "usd")` -> "$64.00". Zero-decimal currencies (JPY) are
 * handled through Intl's own fraction digits. Set `trimZeroDecimals` to get
 * "$64" for whole amounts (marketing prices).
 */
export function formatMoney(
  minorUnits: number,
  currency: string,
  options: { locale?: string; trimZeroDecimals?: boolean } = {},
): string {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const code = currency.trim().toUpperCase() || "USD";
  const digits = fractionDigits(code, locale);
  const major = minorUnits / 10 ** digits;
  const whole = Number.isInteger(major);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      minimumFractionDigits: options.trimZeroDecimals && whole ? 0 : digits,
      maximumFractionDigits: digits,
    }).format(major);
  } catch {
    // Unknown currency code: fall back to a plain number with the code.
    return `${major.toFixed(2)} ${code}`;
  }
}

/** Format a whole-unit amount (e.g. the `8` in `PRICING.monthly.amount`). */
export function formatMajorMoney(amount: number, currency = "usd", options: { locale?: string } = {}): string {
  const digits = fractionDigits(currency.toUpperCase(), options.locale ?? DEFAULT_LOCALE);
  return formatMoney(Math.round(amount * 10 ** digits), currency, { ...options, trimZeroDecimals: true });
}

export type DateInput = string | number | Date | null | undefined;

/** Stripe timestamps are unix seconds; app timestamps are ISO strings. */
export function toDate(value: DateInput, unit: "ms" | "s" = "ms"): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date =
    value instanceof Date ? value : new Date(typeof value === "number" && unit === "s" ? value * 1000 : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Format a date as "Mar 4, 2027". UTC so server and browser render the same
 * text (no hydration mismatch). Returns an em dash for missing values.
 */
export function formatDate(
  value: DateInput,
  options: { locale?: string; unit?: "ms" | "s"; withYear?: boolean } = {},
): string {
  const date = toDate(value, options.unit);
  if (!date) return "—";
  return new Intl.DateTimeFormat(options.locale ?? DEFAULT_LOCALE, {
    month: "short",
    day: "numeric",
    ...(options.withYear === false ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(date);
}

/** "month" -> "monthly", "year" -> "yearly". */
export function intervalAdjective(interval: "month" | "year" | null | undefined): string {
  if (interval === "year") return "Yearly";
  if (interval === "month") return "Monthly";
  return "—";
}

/** "month" -> "/ month". */
export function intervalSuffix(interval: "month" | "year" | null | undefined): string {
  if (interval === "year") return "/ year";
  if (interval === "month") return "/ month";
  return "";
}

/** Only https links from Stripe are rendered as hrefs. */
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
