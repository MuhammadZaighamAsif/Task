/**
 * Column key generation, type inference and value coercion. Pure (no I/O).
 *
 * Principle: never lose data. Coercion turns "$1,200.50" into 1200.5 when the
 * column is a number/currency column, but a value that doesn't fit the type is
 * kept as its original (trimmed) text rather than being dropped.
 */
import type { CellValue, Column, ColumnType, RowData } from "./types";

/** What the file parsers hand to detection: spreadsheet cells as JSON primitives. */
export type RawCell = string | number | boolean | null;

export type DateOrder = "dmy" | "mdy";

/** A column is typed when at least this share of its non-empty values match. */
export const TYPE_MATCH_THRESHOLD = 0.8;

const MAX_KEY_LENGTH = 40;
const MAX_LABEL_LENGTH = 80;
const MAX_SAFE_ABS = 1e15;

// ---------------------------------------------------------------------------
// Column keys and labels
// ---------------------------------------------------------------------------

/** "Due Date (UTC)" -> "due_date_utc". Keeps letters/digits from any script. */
export function slugifyKey(input: string): string {
  const slug = input
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, MAX_KEY_LENGTH)
    .replace(/_+$/g, "");
  return slug;
}

/**
 * Unique snake_case keys and display labels for a header row. Empty headers
 * become "Column N"; duplicate keys become `name`, `name_2`, `name_3`; duplicate
 * labels get a " (2)" suffix so people can tell them apart.
 */
export function buildColumnDefs(headers: string[]): { key: string; label: string }[] {
  const usedKeys = new Set<string>();
  const usedLabels = new Map<string, number>();
  return headers.map((header, index) => {
    const trimmed = header.replace(/\s+/g, " ").trim().slice(0, MAX_LABEL_LENGTH).trim();
    const baseLabel = trimmed || `Column ${index + 1}`;
    const baseKey = slugifyKey(baseLabel) || `column_${index + 1}`;

    let key = baseKey;
    let n = 2;
    while (usedKeys.has(key)) {
      const suffix = `_${n}`;
      key = `${baseKey.slice(0, MAX_KEY_LENGTH - suffix.length)}${suffix}`;
      n += 1;
    }
    usedKeys.add(key);

    const seen = (usedLabels.get(baseLabel.toLowerCase()) ?? 0) + 1;
    usedLabels.set(baseLabel.toLowerCase(), seen);
    const label = seen === 1 ? baseLabel : `${baseLabel} (${seen})`;
    return { key, label };
  });
}

// ---------------------------------------------------------------------------
// Emptiness
// ---------------------------------------------------------------------------

export function isEmptyCell(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  return false;
}

// ---------------------------------------------------------------------------
// Text patterns
// ---------------------------------------------------------------------------

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;
const URL_STRICT_RE = /^(?:https?:\/\/|www\.)[^\s]+$/i;
const URL_LOOSE_RE = /^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#]\S*)?$/i;

export function isValidEmail(value: string): boolean {
  const v = value.trim();
  return v.length <= 254 && EMAIL_RE.test(v);
}

export function isValidUrl(value: string, loose = true): boolean {
  const v = value.trim();
  if (v.length > 2048) return false;
  return URL_STRICT_RE.test(v) || (loose && URL_LOOSE_RE.test(v) && !isValidEmail(v));
}

function digitCount(value: string): number {
  return (value.match(/\d/g) ?? []).length;
}

/** Digits with common phone punctuation, 7 to 15 digits. */
export function isValidPhone(value: string): boolean {
  const v = value.trim();
  if (!/^\+?[\d\s().-]{6,28}$/.test(v)) return false;
  const digits = digitCount(v);
  return digits >= 7 && digits <= 15;
}

/** A phone number we're confident about without a header hint: formatted, not a plain number or date. */
function isConfidentPhone(value: string): boolean {
  const v = value.trim();
  if (!isValidPhone(v)) return false;
  const formatted = v.startsWith("+") || /[\s()-]/.test(v) || /^0\d/.test(v);
  if (!formatted) return false;
  if (parseNumeric(v) !== null) return /^0\d/.test(v);
  return true;
}

// ---------------------------------------------------------------------------
// Numbers and currency
// ---------------------------------------------------------------------------

const SYMBOL_PREFIX_RE = /^(?:us\$|rs\.?|pkr|usd|eur|gbp|aed|inr|[$£€¥₹₨])\s*/i;
const SYMBOL_SUFFIX_RE = /\s*(?:rs\.?|pkr|usd|eur|gbp|aed|inr|[$£€¥₹₨])$/i;
// Digits grouped in threes (1,234,567) or the South Asian way: the last three, then pairs (12,34,567 is 1.2 million).
const NUMBER_BODY_RE = /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d+)(?:\.\d+)?$|^\.\d+$/;

export type ParsedNumber = { value: number; symbol: boolean; leadingZero: boolean };

/**
 * Parse "1,200.50", "$1,200", "Rs 5,000", "(300.00)", "-45". Returns null when
 * the text is not a plain number (so "12 apples" or "1e5" stay text).
 */
export function parseNumeric(text: string): ParsedNumber | null {
  let s = text.trim();
  if (!s || s.length > 40) return null;
  let negative = false;
  let symbol = false;

  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  const takeSign = () => {
    const m = /^([+-])\s*/.exec(s);
    if (m) {
      if (m[1] === "-") negative = !negative;
      s = s.slice(m[0].length);
    }
  };
  takeSign();
  const prefix = SYMBOL_PREFIX_RE.exec(s);
  if (prefix) {
    symbol = true;
    s = s.slice(prefix[0].length);
    takeSign();
  }
  const suffix = SYMBOL_SUFFIX_RE.exec(s);
  if (suffix) {
    symbol = true;
    s = s.slice(0, s.length - suffix[0].length);
  }
  s = s.trim();
  if (!NUMBER_BODY_RE.test(s)) return null;

  const leadingZero = /^0\d/.test(s);
  const n = Number(s.replace(/,/g, ""));
  if (!Number.isFinite(n) || Math.abs(n) > MAX_SAFE_ABS) return null;
  return { value: negative ? -n : n, symbol, leadingZero };
}

// ---------------------------------------------------------------------------
// Booleans
// ---------------------------------------------------------------------------

const BOOLEAN_WORDS: Record<string, boolean> = {
  yes: true,
  true: true,
  y: true,
  no: false,
  false: false,
  n: false,
};

export function parseBooleanText(text: string): boolean | null {
  const v = BOOLEAN_WORDS[text.trim().toLowerCase()];
  return v === undefined ? null : v;
}

// ---------------------------------------------------------------------------
// Dates (stored as ISO YYYY-MM-DD)
// ---------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toIso(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return null;
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function expandYear(raw: string): number {
  const n = Number(raw);
  if (raw.length === 4) return n;
  return n < 70 ? 2000 + n : 1900 + n;
}

const ISO_RE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ]00:00(?::00(?:\.0+)?)?Z?)?$/;
const NUMERIC_DATE_RE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/;
const DAY_MONTH_NAME_RE = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{4}|\d{2})$/i;
const MONTH_NAME_DAY_RE = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i;

function monthFromName(name: string): number | null {
  const m = MONTHS[name.slice(0, 3).toLowerCase()];
  return m ?? null;
}

/**
 * Parse a date string to ISO. ISO and month-name forms are unambiguous.
 * d/m/yyyy vs m/d/yyyy: if one part is above 12 the order is obvious,
 * otherwise `order` decides (default day first).
 */
export function parseDateText(text: string, order: DateOrder = "dmy"): string | null {
  const s = text.trim();
  if (!s || s.length > 40) return null;

  let m = ISO_RE.exec(s);
  if (m) return toIso(Number(m[1]), Number(m[2]), Number(m[3]));

  m = NUMERIC_DATE_RE.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = expandYear(m[3]);
    if (a > 12 && b <= 12) return toIso(year, b, a);
    if (b > 12 && a <= 12) return toIso(year, a, b);
    if (a > 12 && b > 12) return null;
    return order === "dmy" ? toIso(year, b, a) : toIso(year, a, b);
  }

  m = DAY_MONTH_NAME_RE.exec(s);
  if (m) {
    const month = monthFromName(m[2]);
    return month ? toIso(expandYear(m[3]), month, Number(m[1])) : null;
  }

  m = MONTH_NAME_DAY_RE.exec(s);
  if (m) {
    const month = monthFromName(m[1]);
    return month ? toIso(Number(m[3]), month, Number(m[2])) : null;
  }
  return null;
}

/** Decide d/m vs m/d for a column from the evidence in its values. Defaults to day first. */
export function detectDateOrder(values: unknown[]): DateOrder {
  let dmy = 0;
  let mdy = 0;
  for (const v of values) {
    if (typeof v !== "string") continue;
    const m = NUMERIC_DATE_RE.exec(v.trim());
    if (!m) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && b <= 12) dmy += 1;
    else if (b > 12 && a <= 12) mdy += 1;
  }
  return mdy > dmy ? "mdy" : "dmy";
}

// ---------------------------------------------------------------------------
// Coercion
// ---------------------------------------------------------------------------

export type ParseOptions = { dateOrder?: DateOrder };
export type ParseResult = { ok: true; value: CellValue } | { ok: false };

const OK_NULL: ParseResult = { ok: true, value: null };

/**
 * Strictly convert a raw value to the column type. `ok: false` means the value
 * doesn't fit; callers decide whether that is an error (user edits, AI plans)
 * or whether to keep the original text (imports).
 */
export function parseValue(raw: unknown, type: ColumnType, options: ParseOptions = {}): ParseResult {
  if (raw === null || raw === undefined) return OK_NULL;
  if (typeof raw === "string" && raw.trim() === "") return OK_NULL;
  if (typeof raw === "object") return { ok: false };

  switch (type) {
    case "text": {
      if (typeof raw === "string") return { ok: true, value: raw.trim() };
      if (typeof raw === "boolean") return { ok: true, value: raw ? "TRUE" : "FALSE" };
      return Number.isFinite(raw) ? { ok: true, value: String(raw) } : { ok: false };
    }
    case "number":
    case "currency": {
      if (typeof raw === "number") {
        return Number.isFinite(raw) && Math.abs(raw) <= MAX_SAFE_ABS ? { ok: true, value: raw } : { ok: false };
      }
      if (typeof raw === "string") {
        const parsed = parseNumeric(raw);
        return parsed ? { ok: true, value: parsed.value } : { ok: false };
      }
      return { ok: false };
    }
    case "date": {
      if (typeof raw !== "string") return { ok: false };
      const iso = parseDateText(raw, options.dateOrder ?? "dmy");
      return iso ? { ok: true, value: iso } : { ok: false };
    }
    case "boolean": {
      if (typeof raw === "boolean") return { ok: true, value: raw };
      if (typeof raw === "number") return raw === 1 || raw === 0 ? { ok: true, value: raw === 1 } : { ok: false };
      if (typeof raw !== "string") return { ok: false };
      const word = raw.trim();
      if (word === "1") return { ok: true, value: true };
      if (word === "0") return { ok: true, value: false };
      const b = parseBooleanText(word);
      return b === null ? { ok: false } : { ok: true, value: b };
    }
    case "email": {
      if (typeof raw !== "string") return { ok: false };
      return isValidEmail(raw) ? { ok: true, value: raw.trim() } : { ok: false };
    }
    case "phone": {
      const text = typeof raw === "number" ? (Number.isInteger(raw) ? String(raw) : "") : typeof raw === "string" ? raw.trim() : "";
      return text && isValidPhone(text) ? { ok: true, value: text } : { ok: false };
    }
    case "url": {
      if (typeof raw !== "string") return { ok: false };
      return isValidUrl(raw) ? { ok: true, value: raw.trim() } : { ok: false };
    }
  }
}

/** Lenient coercion for imports: the typed value when it fits, otherwise the original text. */
export function coerceValue(raw: unknown, type: ColumnType, options: ParseOptions = {}): CellValue {
  const result = parseValue(raw, type, options);
  if (result.ok) return result.value;
  if (typeof raw === "string") return raw.trim() === "" ? null : raw.trim();
  if (typeof raw === "number" || typeof raw === "boolean") return raw;
  return raw === null || raw === undefined ? null : String(raw);
}

// ---------------------------------------------------------------------------
// Type inference
// ---------------------------------------------------------------------------

const CURRENCY_HINT_RE = /price|amount|total|cost|fee|salary|revenue|balance|payment|charge|subtotal|income|expense|budget|\bsales\b|\bpaid\b|\bdue\b/i;
const NOT_CURRENCY_HINT_RE = /qty|quantity|count|items|units|stock|number|\bno\b|reorder|level|age|year/i;
const PHONE_HINT_RE = /phone|mobile|\btel\b|telephone|cell|whatsapp|contact no|fax/i;

export type InferredColumn = { type: ColumnType; dateOrder: DateOrder };

/**
 * Infer a column type from its header and values. A type wins when at least
 * 80% of the non-empty values match it, checked in a fixed order.
 */
export function inferColumn(header: string, values: unknown[]): InferredColumn {
  const nonEmpty = values.filter((v) => !isEmptyCell(v));
  const dateOrder = detectDateOrder(nonEmpty);
  const fallback: InferredColumn = { type: "text", dateOrder };
  const total = nonEmpty.length;
  if (total === 0) return fallback;

  const share = (predicate: (v: string | number | boolean) => boolean): number => {
    let hits = 0;
    for (const v of nonEmpty) {
      if (typeof v === "object") continue;
      if (predicate(v as string | number | boolean)) hits += 1;
    }
    return hits / total;
  };
  const meets = (s: number) => s >= TYPE_MATCH_THRESHOLD;

  // boolean
  if (meets(share((v) => typeof v === "boolean" || (typeof v === "string" && parseBooleanText(v) !== null)))) {
    return { type: "boolean", dateOrder };
  }
  // email, url
  if (meets(share((v) => typeof v === "string" && isValidEmail(v)))) return { type: "email", dateOrder };
  if (meets(share((v) => typeof v === "string" && isValidUrl(v, false)))) return { type: "url", dateOrder };

  // date (checked before phone and number so "2025-01-05" is a date)
  if (meets(share((v) => typeof v === "string" && parseDateText(v, dateOrder) !== null))) {
    return { type: "date", dateOrder };
  }

  // phone: with a header hint, plain digits count; otherwise only formatted numbers
  const phoneHint = PHONE_HINT_RE.test(header);
  if (
    meets(
      share((v) => {
        if (typeof v === "number") return phoneHint && Number.isInteger(v) && isValidPhone(String(v));
        if (typeof v !== "string") return false;
        return phoneHint ? isValidPhone(v) : isConfidentPhone(v);
      }),
    )
  ) {
    return { type: "phone", dateOrder };
  }

  // currency / number
  let numeric = 0;
  let withSymbol = 0;
  let leadingZeros = 0;
  for (const v of nonEmpty) {
    if (typeof v === "number") {
      if (Number.isFinite(v) && Math.abs(v) <= MAX_SAFE_ABS) numeric += 1;
    } else if (typeof v === "string") {
      const p = parseNumeric(v);
      if (p) {
        numeric += 1;
        if (p.symbol) withSymbol += 1;
        if (p.leadingZero) leadingZeros += 1;
      }
    }
  }
  if (meets(numeric / total) && leadingZeros === 0) {
    const symbolShare = numeric === 0 ? 0 : withSymbol / numeric;
    const hint = CURRENCY_HINT_RE.test(header) && !NOT_CURRENCY_HINT_RE.test(header);
    return { type: symbolShare >= 0.5 || hint ? "currency" : "number", dateOrder };
  }

  return fallback;
}

export function inferColumnType(header: string, values: unknown[]): ColumnType {
  return inferColumn(header, values).type;
}

// ---------------------------------------------------------------------------
// Currency codes
// ---------------------------------------------------------------------------

/** Words and symbols that identify a currency, most specific first. */
const CURRENCY_MARKERS: { code: string; re: RegExp }[] = [
  { code: "PKR", re: /(?:\bpkr\b|\brs\.?(?=\s|\d|$|\))|₨)/i },
  { code: "INR", re: /(?:\binr\b|₹)/i },
  { code: "AED", re: /\baed\b/i },
  { code: "GBP", re: /(?:\bgbp\b|£)/i },
  { code: "EUR", re: /(?:\beur\b|€)/i },
  { code: "USD", re: /(?:\busd\b|\bus\$|\$)/i },
];

/** The currency a piece of text points at ("Rs 5,000", "Amount (PKR)", "€12"), if any. */
export function currencyCodeFromText(text: string): string | undefined {
  for (const { code, re } of CURRENCY_MARKERS) if (re.test(text)) return code;
  return undefined;
}

/**
 * Work out which currency a column is in. The header wins ("Amount (PKR)"), then
 * the most common symbol in the cells. Returns undefined when nothing says so.
 */
export function detectCurrencyCode(header: string, values: unknown[]): string | undefined {
  const fromHeader = currencyCodeFromText(header);
  if (fromHeader) return fromHeader;
  const counts = new Map<string, number>();
  for (const v of values) {
    if (typeof v !== "string") continue;
    const code = currencyCodeFromText(v);
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  let best: string | undefined;
  let bestCount = 0;
  for (const [code, count] of counts) {
    if (count > bestCount) {
      best = code;
      bestCount = count;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Whole-sheet detection
// ---------------------------------------------------------------------------

export type DetectedSheet = {
  columns: Column[];
  rows: RowData[];
  /** Labels of date columns written like 05/03/2026 where nothing in the file shows day-first or month-first, so day-first was assumed. */
  assumedDayFirst: string[];
};

/** True when a column has numeric dates (05/03/2026) and no value settles day-first versus month-first. */
export function isDateOrderAssumed(values: unknown[]): boolean {
  let numeric = 0;
  let decided = 0;
  for (const v of values) {
    if (typeof v !== "string") continue;
    const m = NUMERIC_DATE_RE.exec(v.trim());
    if (!m) continue;
    numeric += 1;
    if (Number(m[1]) > 12 || Number(m[2]) > 12) decided += 1;
  }
  return numeric > 0 && decided === 0;
}

/** Turn a parsed sheet (header strings + raw cell rows) into typed columns and clean rows. */
export function detectColumns(headers: string[], rawRows: RawCell[][]): DetectedSheet {
  const defs = buildColumnDefs(headers);
  const inferred = defs.map((def, i) =>
    inferColumn(
      headers[i] ?? "",
      rawRows.map((r) => r[i] ?? null),
    ),
  );
  const columns: Column[] = defs.map((def, i) => {
    const type = inferred[i].type;
    const base: Column = { key: def.key, label: def.label, type };
    if (type !== "currency") return base;
    const currency = detectCurrencyCode(
      headers[i] ?? "",
      rawRows.map((r) => r[i] ?? null),
    );
    return currency ? { ...base, currency } : base;
  });

  const rows: RowData[] = [];
  for (const raw of rawRows) {
    const row: RowData = {};
    let hasValue = false;
    columns.forEach((col, i) => {
      const value = coerceValue(raw[i] ?? null, col.type, { dateOrder: inferred[i].dateOrder });
      row[col.key] = value;
      if (value !== null) hasValue = true;
    });
    if (hasValue) rows.push(row);
  }
  const assumedDayFirst = columns
    .filter((c, i) => c.type === "date" && isDateOrderAssumed(rawRows.map((r) => r[i] ?? null)))
    .map((c) => c.label);
  return { columns, rows, assumedDayFirst };
}
