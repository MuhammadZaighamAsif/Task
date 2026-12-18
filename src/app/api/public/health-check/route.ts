import { NextResponse, type NextRequest } from "next/server";
import { isSameOrigin } from "@/lib/auth/origin";
import { ImportError } from "@/lib/data/errors";
import { analyzeSpreadsheet } from "@/lib/public-health/analyze";
import {
  PUBLIC_BODY_OVERHEAD_BYTES,
  PUBLIC_MAX_FILE_BYTES,
  PUBLIC_RATE_LIMIT,
} from "@/lib/public-health/limits";
import { clientKey, createRateLimiter } from "@/lib/public-health/rate-limit";
import { BodyTooLargeError, readBodyCapped } from "@/lib/public-health/read-body";

// Anonymous endpoint: no session, no cookies, nothing stored, no AI.
export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

// Per INSTANCE (module memory), best effort. See rate-limit.ts.
const limiter = createRateLimiter(PUBLIC_RATE_LIMIT);

function reply(body: Record<string, unknown>, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function fail(status: number, error: string, message: string, headers?: Record<string, string>) {
  return reply({ ok: false, error, message }, status, headers);
}

const TOO_BIG = "That file is larger than 2 MB. Export a smaller part of it, or create a free account to upload bigger files.";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request.headers)) return fail(403, "forbidden", "Cross-site requests are not allowed.");

  const rate = limiter.check(clientKey(request.headers));
  if (!rate.allowed) {
    return fail(429, "rate_limited", "You've run the free check a few times already. Please try again later, or create a free account to keep going.", {
      "Retry-After": String(rate.retryAfterSeconds),
    });
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return fail(415, "unsupported_media_type", "Upload your spreadsheet as a file.");
  }

  const maxBody = PUBLIC_MAX_FILE_BYTES + PUBLIC_BODY_OVERHEAD_BYTES;
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBody) return fail(413, "too_large", TOO_BIG);

  let form: FormData;
  try {
    // The cap is enforced on the bytes actually read, not just the header.
    const body = await readBodyCapped(request.body, maxBody);
    form = await new Response(body as BodyInit, { headers: { "content-type": contentType } }).formData();
  } catch (e) {
    if (e instanceof BodyTooLargeError) return fail(413, "too_large", TOO_BIG);
    return fail(400, "bad_request", "We couldn't read that upload. Please try again.");
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return fail(400, "no_file", "Choose a spreadsheet to check.");
  if (file.size > PUBLIC_MAX_FILE_BYTES) return fail(413, "too_large", TOO_BIG);

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await analyzeSpreadsheet(file.name, bytes);
    return reply({ ok: true, result });
  } catch (e) {
    if (e instanceof ImportError) return fail(400, "invalid_file", e.message);
    // Only the error type is logged: messages from parsers can quote file content.
    console.error("[public/health-check]", e instanceof Error ? e.name : "unknown");
    return fail(500, "server_error", "Something went wrong while checking that file. Please try again.");
  }
}
