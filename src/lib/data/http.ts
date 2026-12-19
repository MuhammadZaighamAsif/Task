import "server-only";

import { NextResponse } from "next/server";
import { getSignedInUserId, getViewer, type Viewer } from "@/lib/entitlements";
import { LIMIT_REACHED, type LimitReachedBody } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import {
  AlreadyUndoneError,
  ImportError,
  NotFoundError,
  NotUndoableError,
  NothingToChangeError,
  PlanError,
  RowLimitError,
  StalePreviewError,
} from "./errors";
import { getDataset, type Db } from "./store";
import type { DatasetSummary } from "./types";

/** JSON response that is never cached (this is private, per-user data). */
export function json(body: unknown, status = 200, headers?: Record<string, string>): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function limitReached(limit: LimitReachedBody["limit"], used?: number, max?: number, message?: string): NextResponse {
  const body: LimitReachedBody & { message?: string } = { error: LIMIT_REACHED, limit, used, max, ...(message ? { message } : {}) };
  return json(body, 402);
}

export const UNAUTHENTICATED = { error: "unauthenticated" } as const;

/** Read a JSON request body; returns undefined when it is missing or malformed. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export function badRequest(message: string, error = "invalid_request"): NextResponse {
  return json({ error, message }, 400);
}

/** Map a thrown error to a friendly, safe response. Internal details are logged, never returned. */
export function errorResponse(e: unknown, scope: string): NextResponse {
  if (e instanceof ImportError) return json({ error: "invalid_file", message: e.message }, 400);
  if (e instanceof RowLimitError) return limitReached("rows", e.used, e.max, e.message);
  if (e instanceof PlanError) return json({ error: "invalid_plan", message: e.message }, 400);
  if (e instanceof NothingToChangeError) return json({ error: "nothing_to_change", message: e.message }, 400);
  if (e instanceof NotUndoableError) return json({ error: "not_undoable", message: e.message }, 400);
  if (e instanceof NotFoundError) return json({ error: "not_found", message: e.message }, 404);
  if (e instanceof StalePreviewError) return json({ error: "stale_preview", message: e.message }, 409);
  if (e instanceof AlreadyUndoneError) return json({ error: "already_undone", message: e.message }, 409);
  console.error(`[${scope}]`, e instanceof Error ? e.message : e);
  return json({ error: "server_error", message: "Something went wrong on our side. Please try again." }, 500);
}

export type Authorized = { viewer: Viewer; supabase: Db };

/** A signed-in (non-guest) viewer and a user-scoped Supabase client, or a 401 response. */
export async function authorize(): Promise<({ ok: true } & Authorized) | { ok: false; response: NextResponse }> {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return { ok: false, response: json(UNAUTHENTICATED, 401) };
  return { ok: true, viewer, supabase: await createClient() };
}

/**
 * Like authorize(), plus the dataset (RLS makes other people's datasets invisible: 404).
 * The plan lookup, the dataset and an optional `extra` read all run at the same time, so the
 * request waits for one database round trip instead of three in a row.
 */
export async function authorizeDataset<T = undefined>(
  id: string,
  extra?: (supabase: Db) => Promise<T>,
): Promise<({ ok: true; dataset: DatasetSummary; extra: T } & Authorized) | { ok: false; response: NextResponse }> {
  const supabase = await createClient();
  try {
    const [viewer, dataset, more] = await Promise.all([getViewer(), getDataset(supabase, id), extra ? extra(supabase) : Promise.resolve(undefined as T)]);
    if (!viewer || viewer.isGuest) return { ok: false, response: json(UNAUTHENTICATED, 401) };
    if (!dataset) return { ok: false, response: json({ error: "not_found", message: "We couldn't find that dataset." }, 404) };
    return { ok: true, viewer, supabase, dataset, extra: more };
  } catch (e) {
    return { ok: false, response: errorResponse(e, "authorizeDataset") };
  }
}

/**
 * For read-only requests: signed-in check (local, no plan lookup) plus the dataset, and an
 * optional `extra` read, all at once. Use authorizeDataset when the plan's limits matter.
 */
export async function authorizeDatasetRead<T = undefined>(
  id: string,
  extra?: (supabase: Db) => Promise<T>,
): Promise<({ ok: true; dataset: DatasetSummary; extra: T; supabase: Db }) | { ok: false; response: NextResponse }> {
  const supabase = await createClient();
  try {
    // allSettled: a signed-out caller can make the table reads fail, and that must answer 401, not 500.
    const [userRes, datasetRes, moreRes] = await Promise.allSettled([getSignedInUserId(), getDataset(supabase, id), extra ? extra(supabase) : Promise.resolve(undefined as T)]);
    if (userRes.status === "rejected") throw userRes.reason;
    if (!userRes.value) return { ok: false, response: json(UNAUTHENTICATED, 401) };
    if (datasetRes.status === "rejected") throw datasetRes.reason;
    if (moreRes.status === "rejected") throw moreRes.reason;
    const dataset = datasetRes.value;
    const more = moreRes.value;
    if (!dataset) return { ok: false, response: json({ error: "not_found", message: "We couldn't find that dataset." }, 404) };
    return { ok: true, supabase, dataset, extra: more };
  } catch (e) {
    return { ok: false, response: errorResponse(e, "authorizeDataset") };
  }
}
