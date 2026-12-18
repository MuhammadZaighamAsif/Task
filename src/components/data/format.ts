import type { CellValue, ColumnType } from "@/lib/data/types";

const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const plainMoneyFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const currencyFormats = new Map<string, Intl.NumberFormat>();

/** Format an amount in the column's own currency; with no known currency, show the plain amount. */
export function formatMoney(n: number, currency?: string): string {
  if (!currency) return plainMoneyFormat.format(n);
  let fmt = currencyFormats.get(currency);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 });
    } catch {
      // Not a code Intl knows: fall back to the plain amount.
      return plainMoneyFormat.format(n);
    }
    currencyFormats.set(currency, fmt);
  }
  return fmt.format(n);
}
const dateFormat = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const dateTimeFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written as `YYYY-MM-DD`. */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return date.getUTCFullYear() === Number(y) && date.getUTCMonth() === Number(m) - 1 && date.getUTCDate() === Number(d);
}

/** Display text for a cell. Empty cells are an empty string. Never throws. */
export function formatCell(value: CellValue | undefined, type: ColumnType, currency?: string): string {
  if (value === null || value === undefined || value === "") return "";
  switch (type) {
    case "currency": {
      const n = typeof value === "number" ? value : Number(value);
      return Number.isFinite(n) ? formatMoney(n, currency) : String(value);
    }
    case "number": {
      const n = typeof value === "number" ? value : Number(value);
      return Number.isFinite(n) ? numberFormat.format(n) : String(value);
    }
    case "date": {
      if (typeof value === "string" && isIsoDate(value)) {
        return dateFormat.format(new Date(`${value}T00:00:00Z`));
      }
      return String(value);
    }
    case "boolean": {
      if (value === true || value === "true") return "Yes";
      if (value === false || value === "false") return "No";
      return String(value);
    }
    default:
      return String(value);
  }
}

/** Numbers and currency read best right-aligned. */
export function isNumericType(type: ColumnType): boolean {
  return type === "number" || type === "currency";
}

/** A safe link target for email, phone and web address cells, or null when it should not be a link. */
export function cellHref(value: CellValue | undefined, type: ColumnType): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  if (type === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? `mailto:${text}` : null;
  if (type === "phone") {
    const digits = text.replace(/[^\d+]/g, "");
    return digits.length >= 5 ? `tel:${digits}` : null;
  }
  if (type === "url") {
    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
    try {
      const url = new URL(candidate);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }
  return null;
}

export const COLUMN_TYPE_LABELS: Record<ColumnType, string> = {
  text: "Text",
  number: "Number",
  currency: "Currency",
  date: "Date",
  boolean: "Yes / No",
  email: "Email",
  phone: "Phone",
  url: "Web address",
};

export type ParsedInput = { ok: true; value: CellValue } | { ok: false; error: string };

/** The text shown in an editor for a stored value. */
export function cellToInput(value: CellValue | undefined, type: ColumnType): string {
  if (value === null || value === undefined) return "";
  if (type === "boolean") return value === true || value === "true" ? "yes" : value === false || value === "false" ? "no" : "";
  return String(value);
}

/**
 * Turn what someone typed into a stored value for the column type, or a plain
 * language error. Blank input is a valid empty cell (`null`).
 */
export function parseInput(raw: string, type: ColumnType): ParsedInput {
  const text = raw.trim();
  if (text === "") return { ok: true, value: null };
  switch (type) {
    case "number":
    case "currency": {
      const cleaned = text.replace(/[$,\s]/g, "");
      const n = Number(cleaned);
      if (cleaned === "" || !Number.isFinite(n)) return { ok: false, error: "Enter a number, like 1250 or 19.99." };
      return { ok: true, value: n };
    }
    case "date": {
      if (!isIsoDate(text)) return { ok: false, error: "Pick a valid date." };
      return { ok: true, value: text };
    }
    case "boolean": {
      const lower = text.toLowerCase();
      if (["yes", "true", "y", "1"].includes(lower)) return { ok: true, value: true };
      if (["no", "false", "n", "0"].includes(lower)) return { ok: true, value: false };
      return { ok: false, error: "Choose Yes or No." };
    }
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)
        ? { ok: true, value: text }
        : { ok: false, error: "Enter an email address like name@company.com." };
    case "url": {
      try {
        const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
        const url = new URL(candidate);
        if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
        return { ok: true, value: text };
      } catch {
        return { ok: false, error: "Enter a web address like example.com." };
      }
    }
    case "phone":
      return text.replace(/\D/g, "").length >= 5
        ? { ok: true, value: text }
        : { ok: false, error: "Enter a phone number with at least 5 digits." };
    default:
      return { ok: true, value: text };
  }
}

export function cellValuesEqual(a: CellValue | undefined, b: CellValue | undefined): boolean {
  return (a ?? null) === (b ?? null);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? singular : plural}`;
}

/** "Showing 1–50 of 312", or "No rows" when empty. */
export function formatRange(page: number, pageSize: number, total: number): string {
  if (total <= 0) return "No rows";
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return `Showing ${start.toLocaleString("en-US")}–${end.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`;
}

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const UNITS: { limit: number; ms: number; name: string }[] = [
  { limit: 60_000, ms: 1000, name: "second" },
  { limit: 3_600_000, ms: 60_000, name: "minute" },
  { limit: 86_400_000, ms: 3_600_000, name: "hour" },
  { limit: 7 * 86_400_000, ms: 86_400_000, name: "day" },
];

/** "just now", "5 minutes ago", "2 hours ago", "3 days ago", then a plain date. */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const diff = now - time;
  if (diff < 45_000) return "just now";
  for (const unit of UNITS) {
    if (diff < unit.limit) {
      const n = Math.max(1, Math.floor(diff / unit.ms));
      return `${n} ${unit.name}${n === 1 ? "" : "s"} ago`;
    }
  }
  return dateFormat.format(new Date(time));
}

/** Full date and time for tooltips, e.g. "Mar 5, 2026, 3:04 PM". */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateTimeFormat.format(date);
}
