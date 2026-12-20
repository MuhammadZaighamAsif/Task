import type {
  ActionPlan,
  ActionPreview,
  ChangeRecord,
  Column,
  ColumnType,
  DataRow,
  DatasetSummary,
  HealthReport,
  QueryPlan,
  QueryResult,
  RowData,
  Where,
} from "@/lib/data/types";
import type { ChartKind } from "@/components/copilot/chart-data";
import type { AlertOp } from "@/lib/data/alerts";
import type { Recipe } from "@/lib/data/recipes";
import type { SheetSummary } from "@/lib/data/parse";
import { LIMIT_REACHED, type LimitReachedBody } from "@/lib/plans";

/** An error from the data API with a message that is safe to show as-is. */
export class ApiError extends Error {
  readonly status: number;
  /** Set when the server answered 402: which paywall to show. */
  readonly limit: LimitReachedBody["limit"] | null;

  constructor(message: string, status: number, limit: LimitReachedBody["limit"] | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.limit = limit;
  }
}

const GENERIC = "Something went wrong. Please try again.";

function messageFor(status: number, body: unknown): string {
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    if (typeof record.message === "string" && record.message) return record.message;
    if (typeof record.error === "string" && record.error && record.error.includes(" ")) return record.error;
  }
  if (status === 401) return "Your session has ended. Please sign in again.";
  if (status === 404) return "We couldn't find that. It may have been deleted.";
  if (status === 413) return "That file is too large. The limit is 5 MB.";
  if (status === 429) return "You're going a little fast. Please wait a moment and try again.";
  return GENERIC;
}

async function parse(res: Response): Promise<unknown> {
  try {
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("We couldn't reach the server. Check your connection and try again.", 0);
  }
  const body = await parse(res);
  if (!res.ok) {
    if (res.status === 402 && body && typeof body === "object" && (body as { error?: unknown }).error === LIMIT_REACHED) {
      const limit = (body as LimitReachedBody).limit;
      throw new ApiError("You've reached your plan limit.", 402, limit);
    }
    throw new ApiError(messageFor(res.status, body), res.status);
  }
  return body as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** A message to show for any thrown value. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : GENERIC;
}

const base = (id: string) => `/api/datasets/${encodeURIComponent(id)}`;

/** What an import created: `id` is the first dataset; a skipped sheet carries a friendly reason. */
export type ImportResult = {
  id: string;
  datasets: { id: string; name: string; sheet: string; rows: number }[];
  skipped: { sheet: string; message: string }[];
};

export type InspectResult = {
  sheets: SheetSummary[];
  /** Spreadsheets the plan still has room for. */
  capacity: { remaining: number; limit: number };
  rowLimit: number;
};

/** Upload a file as a new dataset; for a workbook, `sheets` names the sheets to import (default: the first). */
export async function uploadDataset(file: File, sheets?: string[]): Promise<ImportResult> {
  const form = new FormData();
  form.set("file", file);
  for (const name of sheets ?? []) form.append("sheet", name);
  return request<ImportResult>("/api/datasets", { method: "POST", body: form });
}

/** List a file's sheets (name, rows, first rows) without importing or using any quota. */
export async function inspectUpload(file: File): Promise<InspectResult> {
  const form = new FormData();
  form.set("file", file);
  return request<InspectResult>("/api/datasets/inspect", { method: "POST", body: form });
}

/** Import a Google Sheet shared as "Anyone with the link can view". */
export function importGoogleSheet(url: string): Promise<ImportResult> {
  return request<ImportResult>("/api/datasets/import-url", jsonInit("POST", { url }));
}

export function createSampleDataset(sampleId: string): Promise<{ id: string }> {
  return request<{ id: string }>("/api/datasets/sample", jsonInit("POST", { sampleId }));
}

/** Create an empty sheet with the columns the person chose. */
export function createBlankDataset(input: { name: string; columns: { label: string; type: ColumnType }[] }): Promise<{ id: string }> {
  return request<{ id: string }>("/api/datasets/blank", jsonInit("POST", input));
}

const summaryInFlight = new Map<string, Promise<DatasetSummary>>();

/**
 * The dataset's name, columns and row count. Callers that ask at the same moment
 * (the table and the assistant both refresh after a change) share one request.
 */
export function getDatasetSummary(id: string): Promise<DatasetSummary> {
  const pending = summaryInFlight.get(id);
  if (pending) return pending;
  const promise = request<{ dataset: DatasetSummary }>(base(id), { cache: "no-store" })
    .then((body) => body.dataset)
    .finally(() => summaryInFlight.delete(id));
  summaryInFlight.set(id, promise);
  return promise;
}

export async function updateDataset(
  id: string,
  patch: { name?: string; tabName?: string; columns?: Column[] },
): Promise<DatasetSummary> {
  return (await request<{ dataset: DatasetSummary }>(base(id), jsonInit("PATCH", patch))).dataset;
}

/** Add an empty tab next to a spreadsheet (which becomes the first tab of a workbook if it was on its own). */
export async function addTab(id: string, input: { name: string; columns?: { label: string; type: ColumnType }[] }): Promise<{ id: string; slug: string; tabName: string }> {
  return (await request<{ tab: { id: string; slug: string; tabName: string } }>(`${base(id)}/tabs`, jsonInit("POST", input))).tab;
}

export function deleteDataset(id: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(base(id), { method: "DELETE" });
}

export type RowsQuery = {
  search: string;
  sort: { key: string; dir: "asc" | "desc" } | null;
  page: number;
  /** Rows to skip. Takes precedence over `page` when set. */
  offset?: number;
  pageSize: number;
  where: Where | null;
};

export type RowsPage = { rows: DataRow[]; total: number; page: number; pageSize: number };

export function rowsUrl(id: string, query: RowsQuery): string {
  const params = new URLSearchParams();
  if (query.search.trim()) params.set("search", query.search.trim());
  if (query.sort) {
    params.set("sort", query.sort.key);
    params.set("dir", query.sort.dir);
  }
  params.set("page", String(query.page));
  if (query.offset !== undefined) params.set("offset", String(query.offset));
  params.set("pageSize", String(query.pageSize));
  if (query.where) params.set("where", JSON.stringify(query.where));
  return `${base(id)}/rows?${params.toString()}`;
}

export function fetchRows(id: string, query: RowsQuery, signal?: AbortSignal): Promise<RowsPage> {
  return request<RowsPage>(rowsUrl(id, query), { signal, cache: "no-store" });
}

export function insertRow(id: string, data: RowData): Promise<{ row: DataRow; changeId: string }> {
  return request(`${base(id)}/rows`, jsonInit("POST", { data }));
}

export function updateRow(id: string, rowId: string, data: RowData): Promise<{ row: DataRow; changeId: string }> {
  return request(`${base(id)}/rows/${encodeURIComponent(rowId)}`, jsonInit("PATCH", { data }));
}

export function removeRow(id: string, rowId: string): Promise<{ ok: true; changeId: string }> {
  return request(`${base(id)}/rows/${encodeURIComponent(rowId)}`, { method: "DELETE" });
}

export async function previewAction(id: string, plan: ActionPlan): Promise<ActionPreview> {
  return (await request<{ preview: ActionPreview }>(`${base(id)}/actions/preview`, jsonInit("POST", { plan }))).preview;
}

/** `expect` is the preview's fingerprint: the server refuses (409) if the data no longer matches what the preview showed. */
export function applyAction(id: string, plan: ActionPlan, expect?: string): Promise<{ changeId: string; affected: number }> {
  return request(`${base(id)}/actions/apply`, jsonInit("POST", { plan, actor: "user", ...(expect ? { expect } : {}) }));
}

export async function fetchChanges(id: string, signal?: AbortSignal): Promise<ChangeRecord[]> {
  return (await request<{ changes: ChangeRecord[] }>(`${base(id)}/changes`, { signal, cache: "no-store" })).changes;
}

export function undoChange(id: string, changeId: string): Promise<{ changeId: string; affected: number }> {
  return request(`${base(id)}/changes/${encodeURIComponent(changeId)}/undo`, { method: "POST" });
}

export async function runHealthCheck(id: string): Promise<HealthReport> {
  return (await request<{ report: HealthReport }>(`${base(id)}/health`, { method: "POST" })).report;
}

export function exportUrl(id: string, format: "xlsx" | "csv" | "pdf"): string {
  return `${base(id)}/export?format=${format}`;
}

/** One suggested chart: the numbers are computed by the server from the real rows. */
export type ChartCardData = {
  id: string;
  title: string;
  reason: string;
  source: "ai" | "auto";
  /** The checked question behind the chart; sent back to pin it. */
  plan: QueryPlan;
  result: Extract<QueryResult, { kind: "groups" }>;
};

export type ChartSuggestions = { charts: ChartCardData[]; ai: boolean; note: string | null };

/**
 * Ask for the charts that suit this sheet. "auto" is instant and free (picked by code); "full" adds the AI's picks
 * and uses one AI message.
 */
export async function fetchChartSuggestions(id: string, mode: "auto" | "full" = "full"): Promise<ChartSuggestions> {
  return request<ChartSuggestions>(`${base(id)}/charts${mode === "auto" ? "?mode=auto" : ""}`, { method: "POST" });
}

/* ------------------------------ Share link ------------------------------ */

export type ShareStatus = { shared: false } | { shared: true; path: string };

export function fetchShare(id: string): Promise<ShareStatus> {
  return request<ShareStatus>(`${base(id)}/share`, { cache: "no-store" });
}

export function enableShare(id: string): Promise<ShareStatus> {
  return request<ShareStatus>(`${base(id)}/share`, { method: "POST" });
}

export function disableShare(id: string): Promise<ShareStatus> {
  return request<ShareStatus>(`${base(id)}/share`, { method: "DELETE" });
}

/* ----------------------------- Pinned charts ----------------------------- */

export type PinnedChartData = {
  id: string;
  title: string;
  plan: QueryPlan;
  kind: ChartKind | null;
  /** Null when the chart can no longer be drawn (a column it used was removed). */
  result: Extract<QueryResult, { kind: "groups" }> | null;
};

export async function fetchPins(id: string): Promise<PinnedChartData[]> {
  const body = await request<{ pins: PinnedChartData[] }>(`${base(id)}/pins`, { cache: "no-store" });
  return body.pins;
}

/** What is pinned, without counting the numbers (cheap): used to mark charts as already pinned. */
export async function fetchPinnedPlans(id: string): Promise<PinnedChartData[]> {
  const body = await request<{ pins: PinnedChartData[] }>(`${base(id)}/pins?plans=1`, { cache: "no-store" });
  return body.pins;
}

export async function pinChart(id: string, input: { title: string; plan: QueryPlan; kind?: ChartKind | null }): Promise<void> {
  await request<unknown>(`${base(id)}/pins`, jsonInit("POST", input));
}

export async function unpinChart(id: string, pinId: string): Promise<void> {
  await request<unknown>(`${base(id)}/pins/${encodeURIComponent(pinId)}`, { method: "DELETE" });
}

export async function setPinnedKind(id: string, pinId: string, kind: ChartKind | null): Promise<void> {
  await request<unknown>(`${base(id)}/pins/${encodeURIComponent(pinId)}`, jsonInit("PATCH", { kind }));
}

/* -------------------------------- Alerts -------------------------------- */

export type AlertData = {
  id: string;
  name: string;
  plan: QueryPlan;
  op: AlertOp;
  threshold: number;
  active: boolean;
  notifyEmail: boolean;
  /** The watched number right now, counted from the live rows (null when it can't be counted). */
  value: number | null;
  /** Whether it is over its line right now. */
  triggered: boolean;
};

export async function fetchAlerts(id: string): Promise<AlertData[]> {
  const body = await request<{ alerts: AlertData[] }>(`${base(id)}/alerts`, { cache: "no-store" });
  return body.alerts;
}

export async function createAlert(
  id: string,
  input: { name: string; plan: QueryPlan; op: AlertOp; threshold: number; notifyEmail: boolean },
): Promise<void> {
  await request<unknown>(`${base(id)}/alerts`, jsonInit("POST", input));
}

export async function changeAlert(id: string, alertId: string, patch: { active?: boolean; notifyEmail?: boolean }): Promise<void> {
  await request<unknown>(`${base(id)}/alerts/${encodeURIComponent(alertId)}`, jsonInit("PATCH", patch));
}

export async function deleteAlert(id: string, alertId: string): Promise<void> {
  await request<unknown>(`${base(id)}/alerts/${encodeURIComponent(alertId)}`, { method: "DELETE" });
}

/* -------------------------------- Recipes ------------------------------- */

export async function fetchRecipes(): Promise<Recipe[]> {
  const body = await request<{ recipes: Recipe[] }>("/api/recipes", { cache: "no-store" });
  return body.recipes;
}

export async function saveRecipe(prompt: string): Promise<Recipe> {
  const body = await request<{ recipe: Recipe }>("/api/recipes", jsonInit("POST", { prompt }));
  return body.recipe;
}

export async function deleteRecipe(id: string): Promise<void> {
  await request<unknown>(`/api/recipes/${encodeURIComponent(id)}`, { method: "DELETE" });
}
