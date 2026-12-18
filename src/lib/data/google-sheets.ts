/**
 * Importing a Google Sheet that is shared as "Anyone with the link can view".
 *
 * SSRF safety is the whole design: the pasted URL is never fetched. We pull only
 * the spreadsheet id (and an optional tab id) out of it with a strict pattern,
 * then fetch a fixed export URL built from those. Redirects are followed by hand,
 * at most 3, and only to Google's own hosts over https.
 */

export const MAX_SHEET_BYTES = 5 * 1024 * 1024;
export const FETCH_TIMEOUT_MS = 15_000;
export const MAX_REDIRECTS = 3;

export const PRIVATE_SHEET_MESSAGE = "We couldn't read that sheet. Make sure the link is set to 'Anyone with the link can view', then try again.";
export const BAD_LINK_MESSAGE = "That doesn't look like a Google Sheets link. Copy the address of your sheet from the browser (it starts with https://docs.google.com/spreadsheets/d/) and paste it here.";

export type SheetsLink = {
  /** Spreadsheet id: 20 to 200 letters, digits, "-" or "_". */
  id: string;
  /** Tab id (the number after `gid=` in the address), when the link points at one tab. */
  gid?: string;
};

const MAX_URL_LENGTH = 2048;
const ID_PATTERN = "[A-Za-z0-9_-]{20,200}";
// Anchored at both ends. "docs.google.com" must be followed by "/", so look-alikes
// (docs.google.com.evil.com), userinfo (docs.google.com@evil.com) and http all fail.
const LINK_PREFIX = "https://docs.google.com/spreadsheets/d/";
const LINK_RE = new RegExp(`^https://docs\\.google\\.com/spreadsheets/d/(${ID_PATTERN})(?:[/?#]\\S*)?$`, "i");
const GID_RE = /[?&#]gid=(\d{1,18})(?!\d)/;

/** The spreadsheet id and tab id from a pasted link, or null when it isn't a Google Sheets link. */
export function parseGoogleSheetsUrl(input: string): SheetsLink | null {
  const text = input.trim();
  if (!text || text.length > MAX_URL_LENGTH) return null;
  const match = LINK_RE.exec(text);
  if (!match) return null;
  const rest = text.slice(LINK_PREFIX.length + match[1].length);
  const gid = GID_RE.exec(rest)?.[1];
  return gid ? { id: match[1], gid } : { id: match[1] };
}

/** A tab id typed on its own (digits only), or null. */
export function normalizeGid(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return /^\d{1,18}$/.test(value.trim()) ? value.trim() : undefined;
}

/** The only URL we ever request first: a fixed template filled with the validated id. */
export function buildExportUrl(link: SheetsLink): string {
  const base = `https://docs.google.com/spreadsheets/d/${link.id}/export?format=csv`;
  return link.gid ? `${base}&gid=${link.gid}` : base;
}

/** Hosts a redirect may go to: Google's docs host and Google's user-content hosts. */
export function isAllowedGoogleHost(hostname: string): boolean {
  return hostname === "docs.google.com" || hostname.endsWith(".googleusercontent.com");
}

/** True for a plain https URL on an allowed host: no credentials, no custom port. */
export function isAllowedFetchUrl(url: URL): boolean {
  return url.protocol === "https:" && !url.username && !url.password && url.port === "" && isAllowedGoogleHost(url.hostname);
}

export type SheetsFetchErrorCode = "not_public" | "not_found" | "bad_redirect" | "too_many_redirects" | "not_csv" | "too_large" | "timeout" | "rate_limited" | "failed";

/** The sheet couldn't be fetched. The message is written for the person and is safe to show. */
export class SheetsFetchError extends Error {
  readonly code: SheetsFetchErrorCode;
  constructor(code: SheetsFetchErrorCode, message: string) {
    super(message);
    this.name = "SheetsFetchError";
    this.code = code;
  }
}

const FAILED = "We couldn't import that sheet from Google. Please try again in a moment.";

export type FetchSheetOptions = {
  /** Injected so tests need no network. Defaults to the global fetch. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
};

export type FetchedSheet = { bytes: Uint8Array; /** A file name taken from Google's response, ending in .csv. */ filename: string | null };

const CSV_TYPES = new Set(["text/csv", "application/csv", "text/comma-separated-values"]);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function isCsvContentType(header: string | null): boolean {
  if (!header) return false;
  return CSV_TYPES.has(header.split(";")[0].trim().toLowerCase());
}

/** The file name from a Content-Disposition header, cleaned and ending in ".csv", or null. */
export function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  let name: string | null = null;
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  if (star) {
    try {
      name = decodeURIComponent(star[1].trim());
    } catch {
      name = null;
    }
  }
  if (!name) {
    const plain = /filename\s*=\s*"([^"]*)"/.exec(header) ?? /filename\s*=\s*([^;]+)/.exec(header);
    name = plain ? plain[1].trim() : null;
  }
  if (!name) return null;
  const clean = name.replace(/[\\/\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!clean) return null;
  return /\.csv$/i.test(clean) ? clean : `${clean}.csv`;
}

/** Read the body up to `maxBytes`; past that, stop reading and report too_large. */
async function readLimited(response: Response, maxBytes: number): Promise<Uint8Array> {
  const tooLarge = () => new SheetsFetchError("too_large", "That sheet is larger than 5 MB. Remove unused rows or columns, or import a smaller tab.");
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw tooLarge();
  }
  if (!response.body) return new Uint8Array(0);

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw tooLarge();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Download one sheet as CSV. Only ever requests the fixed export URL for the
 * validated link, plus redirect targets on allowed hosts.
 */
export async function fetchGoogleSheetCsv(link: SheetsLink, options: FetchSheetOptions = {}): Promise<FetchedSheet> {
  const { fetchImpl = fetch, timeoutMs = FETCH_TIMEOUT_MS, maxBytes = MAX_SHEET_BYTES, maxRedirects = MAX_REDIRECTS } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let current = new URL(buildExportUrl(link));
    for (let hop = 0; ; hop += 1) {
      const response = await fetchImpl(current.toString(), {
        redirect: "manual",
        signal: controller.signal,
        credentials: "omit",
        headers: { Accept: "text/csv" },
        cache: "no-store",
      });

      if (REDIRECT_STATUSES.has(response.status)) {
        await response.body?.cancel().catch(() => undefined);
        if (hop >= maxRedirects) throw new SheetsFetchError("too_many_redirects", FAILED);
        const location = response.headers.get("location");
        let next: URL | null = null;
        try {
          next = location ? new URL(location, current) : null;
        } catch {
          next = null;
        }
        if (!next) throw new SheetsFetchError("bad_redirect", FAILED);
        if (!isAllowedFetchUrl(next)) {
          // A private sheet sends you to a Google sign-in page; anything else is just refused.
          const google = next.protocol === "https:" && next.hostname === "accounts.google.com";
          throw google ? new SheetsFetchError("not_public", PRIVATE_SHEET_MESSAGE) : new SheetsFetchError("bad_redirect", FAILED);
        }
        current = next;
        continue;
      }

      if (response.status === 401 || response.status === 403) {
        await response.body?.cancel().catch(() => undefined);
        throw new SheetsFetchError("not_public", PRIVATE_SHEET_MESSAGE);
      }
      if (response.status === 404) {
        await response.body?.cancel().catch(() => undefined);
        throw new SheetsFetchError("not_found", "We couldn't find that spreadsheet. Check the link and try again.");
      }
      if (response.status === 429) {
        await response.body?.cancel().catch(() => undefined);
        throw new SheetsFetchError("rate_limited", "Google is asking us to slow down. Please try again in a minute.");
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new SheetsFetchError("failed", FAILED);
      }
      if (!isCsvContentType(response.headers.get("content-type"))) {
        // A private sheet answers with an HTML sign-in page instead of data.
        await response.body?.cancel().catch(() => undefined);
        throw new SheetsFetchError("not_csv", PRIVATE_SHEET_MESSAGE);
      }

      const bytes = await readLimited(response, maxBytes);
      return { bytes, filename: filenameFromDisposition(response.headers.get("content-disposition")) };
    }
  } catch (e) {
    if (e instanceof SheetsFetchError) throw e;
    if (controller.signal.aborted) throw new SheetsFetchError("timeout", "Google took too long to answer. Please try again.");
    throw new SheetsFetchError("failed", FAILED);
  } finally {
    clearTimeout(timer);
  }
}
