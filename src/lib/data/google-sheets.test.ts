import { describe, expect, it } from "vitest";
import {
  buildExportUrl,
  fetchGoogleSheetCsv,
  filenameFromDisposition,
  isAllowedFetchUrl,
  normalizeGid,
  parseGoogleSheetsUrl,
  PRIVATE_SHEET_MESSAGE,
  SheetsFetchError,
} from "./google-sheets";

const ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-aBc";
const BASE = `https://docs.google.com/spreadsheets/d/${ID}`;

describe("parseGoogleSheetsUrl", () => {
  it("accepts the common link shapes", () => {
    expect(parseGoogleSheetsUrl(`${BASE}/edit`)).toEqual({ id: ID });
    expect(parseGoogleSheetsUrl(`${BASE}`)).toEqual({ id: ID });
    expect(parseGoogleSheetsUrl(`${BASE}/`)).toEqual({ id: ID });
    expect(parseGoogleSheetsUrl(`${BASE}/edit?usp=sharing`)).toEqual({ id: ID });
    expect(parseGoogleSheetsUrl(`  ${BASE}/edit  `)).toEqual({ id: ID });
  });

  it("reads the tab id from the hash or the query", () => {
    expect(parseGoogleSheetsUrl(`${BASE}/edit#gid=12345`)).toEqual({ id: ID, gid: "12345" });
    expect(parseGoogleSheetsUrl(`${BASE}/edit?usp=sharing&gid=0#gid=0`)).toEqual({ id: ID, gid: "0" });
    expect(parseGoogleSheetsUrl(`${BASE}/edit?gid=987`)).toEqual({ id: ID, gid: "987" });
    expect(parseGoogleSheetsUrl(`${BASE}/edit#gid=abc`)).toEqual({ id: ID });
  });

  it("rejects other hosts, look-alikes and userinfo tricks", () => {
    const bad = [
      `https://evil.com/spreadsheets/d/${ID}/edit`,
      `https://docs.google.com.evil.com/spreadsheets/d/${ID}/edit`,
      `https://evildocs.google.com/spreadsheets/d/${ID}/edit`,
      `https://docs.google.com@evil.com/spreadsheets/d/${ID}/edit`,
      `https://docs.google.com:pw@evil.com/spreadsheets/d/${ID}/edit`,
      `https://evil.com/?u=https://docs.google.com/spreadsheets/d/${ID}/edit`,
      `https://evil.com/https://docs.google.com/spreadsheets/d/${ID}`,
      `https://docs.google.com\\@evil.com/spreadsheets/d/${ID}`,
      `https://docs.google.com:8080/spreadsheets/d/${ID}/edit`,
      `https://drive.google.com/spreadsheets/d/${ID}/edit`,
      `https://sheets.google.com/spreadsheets/d/${ID}/edit`,
      `https://docs.google.com/document/d/${ID}/edit`,
      `https://docs.google.com/spreadsheets/u/0/d/${ID}/edit`,
    ];
    for (const url of bad) expect(parseGoogleSheetsUrl(url), url).toBeNull();
  });

  it("rejects http, other schemes and junk", () => {
    expect(parseGoogleSheetsUrl(`http://docs.google.com/spreadsheets/d/${ID}/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl(`ftp://docs.google.com/spreadsheets/d/${ID}/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl(`//docs.google.com/spreadsheets/d/${ID}/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl(`docs.google.com/spreadsheets/d/${ID}/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl("")).toBeNull();
    expect(parseGoogleSheetsUrl("   ")).toBeNull();
    expect(parseGoogleSheetsUrl("not a url")).toBeNull();
    expect(parseGoogleSheetsUrl(`${BASE}/edit\nhttps://evil.com`)).toBeNull();
    expect(parseGoogleSheetsUrl(`${BASE}/edit https://evil.com`)).toBeNull();
  });

  it("rejects ids that are too short, too long or contain odd characters", () => {
    expect(parseGoogleSheetsUrl("https://docs.google.com/spreadsheets/d/short/edit")).toBeNull();
    expect(parseGoogleSheetsUrl("https://docs.google.com/spreadsheets/d/e/2PACX/pubhtml")).toBeNull();
    expect(parseGoogleSheetsUrl(`https://docs.google.com/spreadsheets/d/${"a".repeat(19)}/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl(`https://docs.google.com/spreadsheets/d/${"a".repeat(201)}/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl(`https://docs.google.com/spreadsheets/d/${"a".repeat(5000)}/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl(`https://docs.google.com/spreadsheets/d/${"a".repeat(25)}%2e%2e/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl(`https://docs.google.com/spreadsheets/d/${"a".repeat(25)}.evil/edit`)).toBeNull();
    expect(parseGoogleSheetsUrl(`${BASE}/edit?${"x=1&".repeat(1000)}`)).toBeNull();
  });
});

describe("export url", () => {
  it("is a fixed template over the validated id", () => {
    expect(buildExportUrl({ id: ID })).toBe(`${BASE}/export?format=csv`);
    expect(buildExportUrl({ id: ID, gid: "42" })).toBe(`${BASE}/export?format=csv&gid=42`);
  });

  it("normalizes a typed tab id", () => {
    expect(normalizeGid(" 42 ")).toBe("42");
    expect(normalizeGid("4a")).toBeUndefined();
    expect(normalizeGid("../..")).toBeUndefined();
    expect(normalizeGid(undefined)).toBeUndefined();
  });

  it("allows only https on Google's own hosts", () => {
    const ok = ["https://docs.google.com/x", "https://doc-0c-9k-sheets.googleusercontent.com/export/abc"];
    const bad = [
      "http://docs.google.com/x",
      "https://docs.google.com.evil.com/x",
      "https://evilgoogleusercontent.com/x",
      "https://googleusercontent.com/x",
      "https://googleusercontent.com.evil.com/x",
      "https://user:pw@docs.google.com/x",
      "https://docs.google.com:8443/x",
      "https://accounts.google.com/x",
      "https://localhost/x",
      "https://127.0.0.1/x",
      "https://169.254.169.254/latest/meta-data",
      "https://docs.google.com./x",
    ];
    for (const u of ok) expect(isAllowedFetchUrl(new URL(u)), u).toBe(true);
    for (const u of bad) expect(isAllowedFetchUrl(new URL(u)), u).toBe(false);
  });
});

describe("filenameFromDisposition", () => {
  it("prefers the UTF-8 name and always ends in .csv", () => {
    expect(filenameFromDisposition(`attachment; filename="Sales - Q1.csv"; filename*=UTF-8''Sales%20-%20Q1.csv`)).toBe("Sales - Q1.csv");
    expect(filenameFromDisposition('attachment; filename="Plain name"')).toBe("Plain name.csv");
    expect(filenameFromDisposition(`attachment; filename*=UTF-8''Caf%C3%A9.csv`)).toBe("Café.csv");
  });

  it("strips path separators and ignores a missing header", () => {
    expect(filenameFromDisposition('attachment; filename="../../etc/passwd"')).toBe(".. .. etc passwd.csv");
    expect(filenameFromDisposition(null)).toBeNull();
    expect(filenameFromDisposition("inline")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// fetchGoogleSheetCsv with an injected fetch
// ---------------------------------------------------------------------------

type Call = { url: string; init?: RequestInit };

function fakeFetch(handler: (url: string, call: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const impl = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return Promise.resolve(handler(url, calls.length - 1));
  }) as typeof fetch;
  return { impl, calls };
}

const csvResponse = (body: BodyInit = "a,b\n1,2\n", headers: Record<string, string> = {}) =>
  new Response(body, { status: 200, headers: { "content-type": "text/csv; charset=utf-8", ...headers } });
const redirect = (location: string, status = 302) => new Response(null, { status, headers: { location } });

async function failure(promise: Promise<unknown>): Promise<SheetsFetchError> {
  const err = await promise.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(SheetsFetchError);
  return err as SheetsFetchError;
}

describe("fetchGoogleSheetCsv", () => {
  it("requests only the fixed export url, without following redirects automatically", async () => {
    const { impl, calls } = fakeFetch(() => csvResponse("a,b\n1,2\n", { "content-disposition": 'attachment; filename="Stock.csv"' }));
    const out = await fetchGoogleSheetCsv({ id: ID, gid: "7" }, { fetchImpl: impl });
    expect(new TextDecoder().decode(out.bytes)).toBe("a,b\n1,2\n");
    expect(out.filename).toBe("Stock.csv");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${BASE}/export?format=csv&gid=7`);
    expect(calls[0].init?.redirect).toBe("manual");
    expect(calls[0].init?.credentials).toBe("omit");
  });

  it("follows redirects to Google hosts, up to three", async () => {
    const { impl, calls } = fakeFetch((_url, n) => {
      if (n === 0) return redirect(`https://doc-0k-sheets.googleusercontent.com/export/abc`, 307);
      if (n === 1) return redirect("/export/next", 302); // relative, same host
      return csvResponse();
    });
    const out = await fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl });
    expect(out.bytes.byteLength).toBeGreaterThan(0);
    expect(calls.map((c) => c.url)).toEqual([
      `${BASE}/export?format=csv`,
      "https://doc-0k-sheets.googleusercontent.com/export/abc",
      "https://doc-0k-sheets.googleusercontent.com/export/next",
    ]);
  });

  it("stops after three redirects", async () => {
    const { impl, calls } = fakeFetch(() => redirect("https://docs.google.com/again"));
    const err = await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl }));
    expect(err.code).toBe("too_many_redirects");
    expect(calls).toHaveLength(4); // the first request plus three redirects
  });

  it("refuses redirects to other hosts and never requests them", async () => {
    const targets = [
      "https://evil.com/steal",
      "http://docs.google.com/export",
      "https://docs.google.com.evil.com/export",
      "https://user@docs.google.com/export",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost:3000/",
      "https://docs.google.com:8443/export",
      "file:///etc/passwd",
    ];
    for (const target of targets) {
      const { impl, calls } = fakeFetch(() => redirect(target));
      const err = await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl }));
      expect(err.code, target).toBe("bad_redirect");
      expect(calls, target).toHaveLength(1);
    }
  });

  it("treats a redirect to a Google sign-in page as a private sheet", async () => {
    const { impl } = fakeFetch(() => redirect("https://accounts.google.com/ServiceLogin?continue=x"));
    const err = await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl }));
    expect(err.code).toBe("not_public");
    expect(err.message).toBe(PRIVATE_SHEET_MESSAGE);
  });

  it("handles a redirect with no or a broken location", async () => {
    const none = fakeFetch(() => new Response(null, { status: 302 }));
    expect((await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: none.impl }))).code).toBe("bad_redirect");
    const broken = fakeFetch(() => redirect("http://[bad"));
    expect((await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: broken.impl }))).code).toBe("bad_redirect");
  });

  it("explains a sign-in HTML page as a private sheet", async () => {
    const { impl } = fakeFetch(() => new Response("<html>Sign in</html>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }));
    const err = await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl }));
    expect(err.code).toBe("not_csv");
    expect(err.message).toContain("Anyone with the link can view");
  });

  it("rejects a missing or non-csv content type", async () => {
    for (const type of ["application/json", "application/pdf", "text/plain"]) {
      const { impl } = fakeFetch(() => new Response("a,b", { status: 200, headers: { "content-type": type } }));
      expect((await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl }))).code, type).toBe("not_csv");
    }
    const none = fakeFetch(() => new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    // A Response built from bytes has no content-type, so it is refused too.
    expect((await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: none.impl }))).code).toBe("not_csv");
  });

  it("maps error statuses to friendly messages", async () => {
    const cases: [number, string][] = [
      [401, "not_public"],
      [403, "not_public"],
      [404, "not_found"],
      [429, "rate_limited"],
      [500, "failed"],
    ];
    for (const [status, code] of cases) {
      const { impl } = fakeFetch(() => new Response("nope", { status }));
      expect((await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl }))).code, String(status)).toBe(code);
    }
  });

  it("aborts once the body passes the size limit", async () => {
    let cancelled = false;
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1024;
        controller.enqueue(new Uint8Array(1024));
      },
      cancel() {
        cancelled = true;
      },
    });
    const { impl } = fakeFetch(() => csvResponse(stream));
    const err = await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl, maxBytes: 4096 }));
    expect(err.code).toBe("too_large");
    expect(cancelled).toBe(true);
    expect(sent).toBeLessThan(4096 * 4); // read stopped soon after the limit; it did not drain the stream
  });

  it("refuses a body whose declared length is already too large", async () => {
    const { impl } = fakeFetch(() => csvResponse("a,b", { "content-length": String(6 * 1024 * 1024) }));
    expect((await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl }))).code).toBe("too_large");
  });

  it("accepts a body exactly at the limit", async () => {
    const { impl } = fakeFetch(() => csvResponse(new Uint8Array(100).fill(97)));
    const out = await fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl, maxBytes: 100 });
    expect(out.bytes.byteLength).toBe(100);
  });

  it("times out a request that never answers", async () => {
    const impl = ((_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as typeof fetch;
    const err = await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl, timeoutMs: 20 }));
    expect(err.code).toBe("timeout");
  });

  it("turns a network failure into a friendly error", async () => {
    const impl = (() => Promise.reject(new TypeError("fetch failed"))) as typeof fetch;
    const err = await failure(fetchGoogleSheetCsv({ id: ID }, { fetchImpl: impl }));
    expect(err.code).toBe("failed");
    expect(err.message).not.toContain("fetch failed");
  });
});
