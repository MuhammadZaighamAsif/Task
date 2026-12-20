import "server-only";

import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPlanLimits, type Plan } from "@/lib/plans";
import {
  SCHEMA_ROW_ID,
  chunk,
  invertChanges,
  isSchemaChange,
  parseStoredChanges,
  planChanges,
  recoerceRows,
  swapChanges,
  type StoredChange,
  type UndoOps,
} from "./changes";
import { ROW_ID_COLUMN, describeAction, validatePlan } from "./engine";
import {
  AlreadyUndoneError,
  NotFoundError,
  NotUndoableError,
  NothingToChangeError,
  PlanError,
  RowLimitError,
  StalePreviewError,
  StorageError,
} from "./errors";
import { isSlug, slugify, uniqueSlug } from "./slug";
import { MAX_WORKBOOK_TABS, cleanTabName, tabDatasetName, tabNameTaken, workbookBaseName } from "./workbook";
import {
  COLUMN_TYPES,
  PREVIEW_LIMIT,
  type ActionPlan,
  type ActionPreview,
  type ChangeActor,
  type ChangeKind,
  type ChangeRecord,
  type Column,
  type DataRow,
  type DatasetSummary,
  type WorkbookTab,
  type RowActionPlan,
  type RowData,
  type SchemaActionPlan,
  isSchemaPlan,
} from "./types";

export type Db = SupabaseClient;

const READ_PAGE = 1000;
const INSERT_BATCH = 500;
const UPSERT_BATCH = 300;
const DELETE_BATCH = 100;
const MAX_ROWS_HARD_CAP = 50_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function fail(context: string, error: { message: string } | null, partial = false): never {
  throw new StorageError(`${context}: ${error?.message ?? "unknown error"}`, partial);
}

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------

type DatasetDbRow = {
  id: string;
  slug: string;
  name: string;
  source_filename: string | null;
  columns: unknown;
  row_count: number;
  created_at: string;
  updated_at: string;
};

const DATASET_FIELDS = "id, slug, name, source_filename, columns, row_count, created_at, updated_at";

export function parseColumns(json: unknown): Column[] {
  if (!Array.isArray(json)) return [];
  const out: Column[] = [];
  for (const c of json) {
    if (typeof c !== "object" || c === null) continue;
    const r = c as Record<string, unknown>;
    if (typeof r.key !== "string" || typeof r.label !== "string") continue;
    const type = (COLUMN_TYPES as readonly unknown[]).includes(r.type) ? (r.type as Column["type"]) : "text";
    // Only currency columns carry a currency, and only a well-formed ISO code is trusted.
    const currency =
      type === "currency" && typeof r.currency === "string" && /^[A-Z]{3}$/.test(r.currency) ? r.currency : undefined;
    out.push(currency ? { key: r.key, label: r.label, type, currency } : { key: r.key, label: r.label, type });
  }
  return out;
}

function toSummary(row: DatasetDbRow): DatasetSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    sourceFilename: row.source_filename,
    columns: parseColumns(row.columns),
    rowCount: row.row_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

type RowDbRow = { id: string; position: number; data: RowData; updated_at: string };

function toDataRow(row: RowDbRow): DataRow {
  return { id: row.id, position: row.position, data: row.data ?? {}, updatedAt: row.updated_at };
}

// ---------------------------------------------------------------------------
// Datasets
// ---------------------------------------------------------------------------

export async function getDataset(supabase: Db, id: string): Promise<DatasetSummary | null> {
  if (!isUuid(id)) return null;
  const { data, error } = await supabase.from("datasets").select(DATASET_FIELDS).eq("id", id).maybeSingle<DatasetDbRow>();
  if (error) fail("getDataset", error);
  return data ? toSummary(data) : null;
}

/** A dataset by its URL name. Row-level security limits the search to the signed-in owner's datasets. */
export async function getDatasetBySlug(supabase: Db, slug: string): Promise<DatasetSummary | null> {
  if (!isSlug(slug)) return null;
  const { data, error } = await supabase.from("datasets").select(DATASET_FIELDS).eq("slug", slug).maybeSingle<DatasetDbRow>();
  if (error) fail("getDatasetBySlug", error);
  return data ? toSummary(data) : null;
}

/** URL names the owner already uses, optionally ignoring one dataset (the one being renamed). */
async function takenSlugs(supabase: Db, ownerId: string, exceptId?: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("datasets").select("id, slug").eq("owner_id", ownerId);
  if (error) fail("read slugs", error);
  const taken = new Set<string>();
  for (const row of (data ?? []) as { id: string; slug: string }[]) if (row.id !== exceptId) taken.add(row.slug);
  return taken;
}

const UNIQUE_VIOLATION = "23505";

export async function listDatasets(supabase: Db): Promise<DatasetSummary[]> {
  const { data, error } = await supabase.from("datasets").select(DATASET_FIELDS).order("created_at", { ascending: false }).limit(200);
  if (error) fail("listDatasets", error);
  return ((data ?? []) as DatasetDbRow[]).map(toSummary);
}

/**
 * The tabs of the workbook a spreadsheet was imported with, in tab order. Empty when it is an ordinary
 * spreadsheet, and also when the workbook columns are not in the database yet: tabs are a convenience, so
 * a failed read never stops the sheet from opening.
 */
export async function listWorkbookTabs(supabase: Db, datasetId: string): Promise<WorkbookTab[]> {
  if (!isUuid(datasetId)) return [];
  const own = await supabase.from("datasets").select("workbook_id").eq("id", datasetId).maybeSingle<{ workbook_id: string | null }>();
  if (own.error || !own.data?.workbook_id) return [];
  const { data, error } = await supabase
    .from("datasets")
    .select("id, slug, name, tab_name, row_count, tab_position")
    .eq("workbook_id", own.data.workbook_id)
    .order("tab_position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return (data as { id: string; slug: string; name: string; tab_name: string | null; row_count: number | null }[]).map((row) => ({
    id: row.id,
    slug: row.slug,
    label: row.tab_name?.trim() || row.name,
    rowCount: row.row_count ?? 0,
  }));
}

export async function countDatasets(supabase: Db): Promise<number> {
  const { count, error } = await supabase.from("datasets").select("id", { count: "exact", head: true });
  if (error) fail("countDatasets", error);
  return count ?? 0;
}

export async function deleteDataset(supabase: Db, id: string): Promise<void> {
  if (!isUuid(id)) throw new NotFoundError("We couldn't find that dataset.");
  // Remember the workbook (if any) so a lone tab left behind becomes an ordinary spreadsheet. Tabs are a convenience: never block the delete.
  const workbookId = await readWorkbook(supabase, id).then((w) => w?.id ?? null, () => null);
  const { data, error } = await supabase.from("datasets").delete().eq("id", id).select("id");
  if (error) fail("deleteDataset", error);
  if (!data || data.length === 0) throw new NotFoundError("We couldn't find that dataset.");
  if (workbookId) {
    try {
      const left = await readTabs(supabase, workbookId);
      if (left.length === 1) await supabase.from("datasets").update({ workbook_id: null }).eq("id", left[0].id);
    } catch {
      // The tab stays linked to a workbook of one, which looks the same as an ordinary sheet.
    }
  }
}

// ---------------------------------------------------------------------------
// Workbook tabs: add, rename (removing a tab is deleteDataset)
// ---------------------------------------------------------------------------

type TabRow = { id: string; name: string; tab_name: string | null; tab_position: number | null };
type WorkbookTabRow = { id: string; label: string; position: number };

/** Which workbook a spreadsheet belongs to, or null for an ordinary spreadsheet. Throws when the read fails. */
async function readWorkbook(supabase: Db, datasetId: string): Promise<{ id: string; tabName: string | null; position: number } | null> {
  const { data, error } = await supabase
    .from("datasets")
    .select("workbook_id, tab_name, tab_position")
    .eq("id", datasetId)
    .maybeSingle<{ workbook_id: string | null; tab_name: string | null; tab_position: number | null }>();
  if (error) fail("read workbook", error);
  return data?.workbook_id ? { id: data.workbook_id, tabName: data.tab_name, position: data.tab_position ?? 0 } : null;
}

/** The tabs of a workbook with their position, in tab order. Throws when the read fails. */
async function readTabs(supabase: Db, workbookId: string): Promise<WorkbookTabRow[]> {
  const { data, error } = await supabase
    .from("datasets")
    .select("id, name, tab_name, tab_position")
    .eq("workbook_id", workbookId)
    .order("tab_position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) fail("read tabs", error);
  return ((data ?? []) as TabRow[]).map((row) => ({ id: row.id, label: row.tab_name?.trim() || row.name, position: row.tab_position ?? 0 }));
}

/**
 * Adds an empty tab next to a spreadsheet. An ordinary spreadsheet becomes the first tab of a new workbook;
 * a tab of an existing workbook gets the new one after the last. Each tab is its own spreadsheet underneath,
 * so the caller checks the plan's spreadsheet limit first.
 */
export async function addTab(
  supabase: Db,
  args: { ownerId: string; datasetId: string; name: string; columns: Column[] },
): Promise<{ id: string; slug: string; tabName: string }> {
  const source = await getDataset(supabase, args.datasetId);
  if (!source) throw new NotFoundError("We couldn't find that dataset.");
  const tabName = cleanTabName(args.name);
  if (!tabName) throw new PlanError("Give the tab a name.");

  const own = await readWorkbook(supabase, source.id);
  const existing = own ? await readTabs(supabase, own.id) : [{ id: source.id, label: source.name, position: 0 }];
  if (existing.length >= MAX_WORKBOOK_TABS) throw new PlanError(`A workbook can have up to ${MAX_WORKBOOK_TABS} tabs.`);
  if (tabNameTaken(existing, tabName)) throw new PlanError(`There is already a tab called "${tabName}". Choose a different name.`);

  const workbookId = own?.id ?? randomUUID();
  if (!own) {
    const { error } = await supabase
      .from("datasets")
      .update({ workbook_id: workbookId, tab_name: source.name.slice(0, 120), tab_position: 0 })
      .eq("id", source.id);
    if (error) fail("start workbook", error);
  }
  const base = workbookBaseName(source.sourceFilename, source.name, own?.tabName);
  const id = await createDatasetFromRows(supabase, {
    ownerId: args.ownerId,
    name: tabDatasetName(base, tabName),
    sourceFilename: source.sourceFilename,
    columns: args.columns,
    rows: [],
    summary: `Added the tab "${tabName}"`,
    actor: "user",
    workbook: { id: workbookId, tabName, position: Math.max(-1, ...existing.map((t) => t.position)) + 1 },
  });
  const created = await getDataset(supabase, id);
  return { id, slug: created?.slug ?? "", tabName };
}

/**
 * Renames a tab: the label on the tab strip and in My data. The spreadsheet's own name and web address stay as
 * they are. A spreadsheet that is not part of a workbook has no tab, so its name changes instead.
 */
export async function renameTab(supabase: Db, args: { ownerId: string; datasetId: string; name: string }): Promise<DatasetSummary> {
  const tabName = cleanTabName(args.name);
  if (!tabName) throw new PlanError("Give the tab a name.");
  const own = await readWorkbook(supabase, args.datasetId);
  if (!own) return updateDataset(supabase, { ownerId: args.ownerId, datasetId: args.datasetId, name: tabName });
  const tabs = await readTabs(supabase, own.id);
  if (tabNameTaken(tabs, tabName, args.datasetId)) throw new PlanError(`There is already a tab called "${tabName}". Choose a different name.`);
  const { error } = await supabase.from("datasets").update({ tab_name: tabName }).eq("id", args.datasetId);
  if (error) fail("rename tab", error);
  const updated = await getDataset(supabase, args.datasetId);
  if (!updated) throw new NotFoundError("We couldn't find that dataset.");
  return updated;
}

async function rowLimitFor(supabase: Db, ownerId: string): Promise<number> {
  const { data } = await supabase.from("profiles").select("plan").eq("id", ownerId).maybeSingle<{ plan: Plan }>();
  return getPlanLimits(data?.plan === "pro" ? "pro" : "free").rowsPerDataset;
}

/**
 * Store the row count (which also marks the dataset as just updated). When the
 * change cannot alter the count (an edit in place), pass it to skip the count query.
 */
async function refreshRowCount(supabase: Db, datasetId: string, knownCount?: number): Promise<number> {
  let rowCount = knownCount;
  if (rowCount === undefined) {
    const { count, error } = await supabase.from("dataset_rows").select("id", { count: "exact", head: true }).eq("dataset_id", datasetId);
    if (error) fail("count rows", error);
    rowCount = count ?? 0;
  }
  const { error: updateError } = await supabase.from("datasets").update({ row_count: rowCount }).eq("id", datasetId);
  if (updateError) fail("update row_count", updateError);
  return rowCount;
}

/** Create a dataset with its rows and an "import" change record. Cleans up if anything fails. */
export async function createDatasetFromRows(
  supabase: Db,
  args: {
    ownerId: string;
    name: string;
    sourceFilename: string | null;
    columns: Column[];
    rows: RowData[];
    summary: string;
    actor?: ChangeActor;
    /** Set when this sheet is one tab of a workbook imported with several sheets. */
    workbook?: { id: string; tabName: string; position: number };
  },
): Promise<string> {
  const name = args.name.slice(0, 120);
  const base = slugify(name);
  let created: { id: string } | null = null;
  let failure: { message: string; code?: string } | null = null;
  // Two uploads at the same moment can pick the same URL name; the unique index rejects the second, so pick again.
  for (let attempt = 0; attempt < 3 && !created; attempt++) {
    const slug = uniqueSlug(base, await takenSlugs(supabase, args.ownerId));
    const { data, error } = await supabase
      .from("datasets")
      .insert({
        owner_id: args.ownerId,
        slug,
        name,
        source_filename: args.sourceFilename?.slice(0, 255) ?? null,
        columns: args.columns,
        row_count: args.rows.length,
        // Only sent for a workbook import, so ordinary imports do not depend on the workbook columns existing yet.
        ...(args.workbook ? { workbook_id: args.workbook.id, tab_name: args.workbook.tabName.slice(0, 120), tab_position: args.workbook.position } : {}),
      })
      .select("id")
      .single<{ id: string }>();
    if (data && !error) created = data;
    else {
      failure = error;
      if ((error as { code?: string } | null)?.code !== UNIQUE_VIOLATION) break;
    }
  }
  if (!created) fail("create dataset", failure);
  const data = created;

  const datasetId = data.id;
  try {
    let position = 0;
    for (const batch of chunk(args.rows, INSERT_BATCH)) {
      const payload = batch.map((row) => ({ dataset_id: datasetId, owner_id: args.ownerId, position: position++, data: row }));
      const { error: insertError } = await supabase.from("dataset_rows").insert(payload);
      if (insertError) fail("insert rows", insertError);
    }
    const { error: logError } = await supabase.from("dataset_changes").insert({
      dataset_id: datasetId,
      owner_id: args.ownerId,
      actor: args.actor ?? "system",
      kind: "import",
      summary: args.summary.slice(0, 500),
      affected: args.rows.length,
      changes: [],
    });
    if (logError) fail("log import", logError);
  } catch (e) {
    await supabase.from("datasets").delete().eq("id", datasetId);
    throw e;
  }
  return datasetId;
}

/** Most columns a spreadsheet can have. */
const MAX_SHEET_COLUMNS = 100;
/** Keys for new columns: letters, digits and underscores (what `slugifyKey` produces). */
const NEW_COLUMN_KEY = /^[\p{L}\p{N}_]{1,40}$/u;

/** Rename, relabel, retype, add or remove columns. Existing keys cannot change; values are re-coerced when a type changes. */
export async function updateDataset(
  supabase: Db,
  args: { ownerId: string; datasetId: string; name?: string; columns?: Column[] },
): Promise<DatasetSummary> {
  const dataset = await getDataset(supabase, args.datasetId);
  if (!dataset) throw new NotFoundError("We couldn't find that dataset.");

  const patch: { name?: string; slug?: string; columns?: Column[] } = {};
  if (args.name !== undefined) {
    const name = args.name.trim();
    if (name.length < 1 || name.length > 120) throw new PlanError("The name should be between 1 and 120 characters.");
    patch.name = name;
    // The URL follows the name. A rename that maps to the same URL name leaves the address alone.
    if (name !== dataset.name) patch.slug = uniqueSlug(slugify(name), await takenSlugs(supabase, args.ownerId, args.datasetId));
  }

  if (args.columns !== undefined) {
    const next = args.columns;
    const existing = new Set(dataset.columns.map((c) => c.key));
    const nextKeys = new Set(next.map((c) => c.key));
    // Columns can be renamed, retyped, added or taken out. A removed column's values stay stored with each row,
    // so putting the column back (Undo) restores them; at least one column must remain.
    if (nextKeys.size !== next.length) throw new PlanError("Each column needs its own name.");
    if (next.length < 1) throw new PlanError("A spreadsheet needs at least one column.");
    const added = next.filter((c) => !existing.has(c.key));
    if (added.length > 0) {
      if (next.length > MAX_SHEET_COLUMNS) throw new PlanError(`A spreadsheet can have up to ${MAX_SHEET_COLUMNS} columns.`);
      if (added.some((c) => !NEW_COLUMN_KEY.test(c.key))) throw new PlanError("That column name can't be used. Try letters and numbers.");
    }
    for (const c of next) {
      if (c.label.trim().length < 1 || c.label.trim().length > 80) throw new PlanError("Column names should be between 1 and 80 characters.");
      if (!(COLUMN_TYPES as readonly string[]).includes(c.type)) throw new PlanError("That column type isn't supported.");
    }
    // Two columns with the same name can't be told apart by people or by the assistant. Only a new or renamed column is held to this,
    // so a sheet that arrived with repeated names can still be edited.
    const labelOf = (c: { label: string }) => c.label.trim().toLowerCase();
    for (const c of next) {
      const before = dataset.columns.find((o) => o.key === c.key);
      if (before && labelOf(before) === labelOf(c)) continue;
      if (next.some((o) => o.key !== c.key && labelOf(o) === labelOf(c))) throw new PlanError(`There is already a column called "${c.label.trim()}". Choose a different name.`);
    }
    const cleaned = next.map((c) => {
      const base = { key: c.key, label: c.label.trim(), type: c.type };
      // Only currency columns carry a currency; keep the stored one if the client omits it.
      const code = c.type === "currency" ? (c.currency ?? dataset.columns.find((o) => o.key === c.key)?.currency) : undefined;
      return code ? { ...base, currency: code } : base;
    });
    const typeChanged = cleaned.some((c) => dataset.columns.find((o) => o.key === c.key)?.type !== c.type);
    if (typeChanged) {
      const rows = await loadAllRows(supabase, args.datasetId);
      const updates = recoerceRows(rows, dataset.columns, cleaned);
      for (const batch of chunk(updates, UPSERT_BATCH)) {
        const { error } = await supabase.from("dataset_rows").upsert(
          batch.map((r) => ({ id: r.id, dataset_id: args.datasetId, owner_id: args.ownerId, position: r.position, data: r.data })),
          { onConflict: "id" },
        );
        if (error) fail("retype rows", error);
      }
    }
    patch.columns = cleaned;
  }

  if (Object.keys(patch).length > 0) {
    const { error } = await supabase.from("datasets").update(patch).eq("id", args.datasetId);
    if (error) fail("update dataset", error);
  }
  const updated = await getDataset(supabase, args.datasetId);
  if (!updated) throw new NotFoundError("We couldn't find that dataset.");
  return updated;
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

/** Pages fetched at the same time when the row count is known up front. */
const PARALLEL_PAGES = 8;

async function loadRowsPage(supabase: Db, datasetId: string, from: number): Promise<DataRow[]> {
  const { data, error } = await supabase
    .from("dataset_rows")
    .select("id, position, data, updated_at")
    .eq("dataset_id", datasetId)
    .order("position", { ascending: true })
    .order("id", { ascending: true })
    .range(from, from + READ_PAGE - 1);
  if (error) fail("loadAllRows", error);
  return ((data ?? []) as RowDbRow[]).map(toDataRow);
}

/**
 * Every row of a dataset in display order (pages through PostgREST's 1,000-row cap).
 * Pass `expectedCount` (the dataset's stored row count) to fetch the pages in
 * parallel instead of one after another. It is only a hint: if it is stale the
 * result is still complete, because paging carries on until a short page.
 */
export async function loadAllRows(supabase: Db, datasetId: string, expectedCount?: number): Promise<DataRow[]> {
  const out: DataRow[] = [];
  let from = 0;

  if (expectedCount && expectedCount > READ_PAGE) {
    const pages = Math.min(Math.ceil(expectedCount / READ_PAGE), MAX_ROWS_HARD_CAP / READ_PAGE);
    for (let start = 0; start < pages; start += PARALLEL_PAGES) {
      const batch = Array.from({ length: Math.min(PARALLEL_PAGES, pages - start) }, (_, i) =>
        loadRowsPage(supabase, datasetId, (start + i) * READ_PAGE),
      );
      const results = await Promise.all(batch);
      for (const page of results) out.push(...page);
      from = (start + results.length) * READ_PAGE;
      if (results[results.length - 1].length < READ_PAGE) return out;
    }
  }

  for (; from < MAX_ROWS_HARD_CAP; from += READ_PAGE) {
    const page = await loadRowsPage(supabase, datasetId, from);
    out.push(...page);
    if (page.length < READ_PAGE) break;
  }
  return out;
}

/** The first rows in display order: a cheap sample that never reads the whole table. */
export async function loadFirstRows(supabase: Db, datasetId: string, limit: number): Promise<DataRow[]> {
  const { data, error } = await supabase
    .from("dataset_rows")
    .select("id, position, data, updated_at")
    .eq("dataset_id", datasetId)
    .order("position", { ascending: true })
    .order("id", { ascending: true })
    .limit(limit);
  if (error) fail("loadFirstRows", error);
  return ((data ?? []) as RowDbRow[]).map(toDataRow);
}

/** True when the plan targets exactly one row by id (the table's edit and delete buttons). */
function targetsSingleRow(plan: RowActionPlan): string | null {
  if (plan.kind === "insert") return null;
  const { filters, match } = plan.where;
  if (filters.length !== 1 || match !== "all") return null;
  const [filter] = filters;
  return filter.column === ROW_ID_COLUMN && filter.op === "eq" && typeof filter.value === "string" ? filter.value : null;
}

/**
 * The rows a plan can touch, read as cheaply as possible: nothing for an insert
 * (only a row count and the next position are needed), one row for an edit or
 * delete by id, and the whole table otherwise.
 */
async function rowsForPlan(supabase: Db, dataset: DatasetSummary, plan: RowActionPlan, preloaded?: DataRow[]): Promise<DataRow[]> {
  if (preloaded) return preloaded;
  if (plan.kind === "insert") return [];
  const rowId = targetsSingleRow(plan);
  if (rowId) {
    const row = await getRow(supabase, dataset.id, rowId);
    return row ? [row] : [];
  }
  return loadAllRows(supabase, dataset.id, dataset.rowCount);
}

/** Row count and next free position, for inserts (which never need the rows themselves). */
async function insertContext(supabase: Db, datasetId: string): Promise<{ count: number; nextPosition: number }> {
  const [counted, last] = await Promise.all([
    supabase.from("dataset_rows").select("id", { count: "exact", head: true }).eq("dataset_id", datasetId),
    supabase
      .from("dataset_rows")
      .select("position")
      .eq("dataset_id", datasetId)
      .order("position", { ascending: false })
      .limit(1),
  ]);
  if (counted.error) fail("count rows", counted.error);
  if (last.error) fail("last position", last.error);
  const top = (last.data as { position: number }[] | null)?.[0]?.position;
  return { count: counted.count ?? 0, nextPosition: typeof top === "number" ? top + 1 : 0 };
}

export async function getRow(supabase: Db, datasetId: string, rowId: string): Promise<DataRow | null> {
  if (!isUuid(rowId)) return null;
  const { data, error } = await supabase
    .from("dataset_rows")
    .select("id, position, data, updated_at")
    .eq("dataset_id", datasetId)
    .eq("id", rowId)
    .maybeSingle<RowDbRow>();
  if (error) fail("getRow", error);
  return data ? toDataRow(data) : null;
}

export type RowsPageArgs = {
  datasetId: string;
  search?: string;
  sortKey?: string;
  direction?: "asc" | "desc";
  numeric?: boolean;
  offset: number;
  limit: number;
};

/** One page of rows with search + sort done in the database (query_dataset_rows). */
export async function queryRowsPage(supabase: Db, args: RowsPageArgs): Promise<{ rows: DataRow[]; total: number }> {
  const { data, error } = await supabase.rpc("query_dataset_rows", {
    p_dataset_id: args.datasetId,
    p_search: args.search ?? null,
    p_sort_key: args.sortKey ?? null,
    p_sort_dir: args.direction ?? "asc",
    p_offset: args.offset,
    p_limit: args.limit,
    p_numeric: args.numeric ?? false,
  });
  if (error) fail("queryRowsPage", error);
  const list = (data ?? []) as (RowDbRow & { total_count: number | string })[];
  const rows = list.map(toDataRow);
  if (list.length > 0) return { rows, total: Number(list[0].total_count) };
  if (args.offset === 0) return { rows, total: 0 };
  // Past the last page: ask again for the first row just to learn the total.
  const first = await queryRowsPage(supabase, { ...args, offset: 0, limit: 1 });
  return { rows: [], total: first.total };
}

// ---------------------------------------------------------------------------
// Preview and apply
// ---------------------------------------------------------------------------

async function validated(
  supabase: Db,
  datasetId: string,
  plan: unknown,
  known?: DatasetSummary,
): Promise<{ dataset: DatasetSummary; plan: ActionPlan }> {
  const dataset = known && known.id === datasetId ? known : await getDataset(supabase, datasetId);
  if (!dataset) throw new NotFoundError("We couldn't find that dataset.");
  const result = validatePlan(plan, dataset.columns);
  if (!result.ok) throw new PlanError(result.error);
  return { dataset, plan: result.plan };
}

function nextPositionOf(rows: DataRow[]): number {
  return rows.length === 0 ? 0 : Math.max(...rows.map((r) => r.position)) + 1;
}

function assertCapacity(plan: RowActionPlan, currentRows: number, limit: number): void {
  if (plan.kind !== "insert") return;
  const after = currentRows + plan.rows.length;
  if (after > limit) {
    throw new RowLimitError(after, limit, `That would make ${after.toLocaleString("en-US")} rows; your plan supports ${limit.toLocaleString("en-US")} per dataset.`);
  }
}

/** Things the caller already read in this request, so they are not fetched twice. */
export type Preloaded = {
  dataset?: DatasetSummary;
  /** Every row the plan could match (all rows, or the one row for an edit by id). */
  rows?: DataRow[];
  /** The owner's per-dataset row limit, from their plan. */
  rowLimit?: number;
};

/**
 * A short identifier of exactly what a plan does to the data as it is now: which rows, and their values
 * before and after. The preview carries it and the confirm step sends it back, so a change made in
 * between (another tab, another edit) is caught instead of applying something the user never saw.
 * Inserted rows have no id yet, so only their values count.
 */
function fingerprintOf(plan: ActionPlan, dataset: DatasetSummary, changes: StoredChange[]): string {
  const body = isSchemaPlan(plan)
    ? dataset.columns
    : changes.map((c) => [plan.kind === "insert" ? null : c.rowId, c.before, c.after]);
  return createHash("sha256").update(JSON.stringify([plan.kind, body])).digest("hex").slice(0, 32);
}

/** What a plan would do on the current data, without writing anything. */
export async function buildPreview(
  supabase: Db,
  datasetId: string,
  plan: ActionPlan,
  ownerId?: string,
  preloaded: Preloaded = {},
): Promise<ActionPreview> {
  const { dataset, plan: valid } = await validated(supabase, datasetId, plan, preloaded.dataset);
  if (isSchemaPlan(valid)) {
    // A column change touches no row values, so there is nothing to compare row by row.
    return {
      plan: valid,
      summary: describeAction(valid, dataset.rowCount, dataset.columns),
      affected: dataset.rowCount,
      fingerprint: fingerprintOf(valid, dataset, []),
      changes: [],
      truncated: false,
    };
  }
  const rows = await rowsForPlan(supabase, dataset, valid, preloaded.rows);
  let nextPosition = nextPositionOf(rows);
  if (valid.kind === "insert") {
    const context = await insertContext(supabase, datasetId);
    nextPosition = context.nextPosition;
    const limit = preloaded.rowLimit ?? (ownerId ? await rowLimitFor(supabase, ownerId) : undefined);
    if (limit !== undefined) assertCapacity(valid, context.count, limit);
  }
  const changes = planChanges(valid, rows, dataset.columns, { nextPosition, newId: () => null });
  return {
    plan: valid,
    summary: describeAction(valid, changes.length, dataset.columns),
    affected: changes.length,
    fingerprint: fingerprintOf(valid, dataset, changes),
    changes: changes.slice(0, PREVIEW_LIMIT).map((c) => ({ rowId: c.rowId, before: c.before, after: c.after })),
    truncated: changes.length > PREVIEW_LIMIT,
  };
}

async function writeChanges(supabase: Db, ctx: { ownerId: string; datasetId: string }, kind: "insert" | "update" | "delete", changes: StoredChange[], done: StoredChange[]): Promise<void> {
  if (kind === "insert") {
    for (const batch of chunk(changes, INSERT_BATCH)) {
      const { error } = await supabase.from("dataset_rows").insert(
        batch.map((c) => ({ id: c.rowId, dataset_id: ctx.datasetId, owner_id: ctx.ownerId, position: c.position ?? 0, data: c.after })),
      );
      if (error) fail("insert rows", error, done.length > 0);
      done.push(...batch);
    }
  } else if (kind === "update") {
    for (const batch of chunk(changes, UPSERT_BATCH)) {
      const { error } = await supabase.from("dataset_rows").upsert(
        batch.map((c) => ({ id: c.rowId, dataset_id: ctx.datasetId, owner_id: ctx.ownerId, position: c.position ?? 0, data: c.after })),
        { onConflict: "id" },
      );
      if (error) fail("update rows", error, done.length > 0);
      done.push(...batch);
    }
  } else {
    for (const batch of chunk(changes, DELETE_BATCH)) {
      const { error } = await supabase.from("dataset_rows").delete().eq("dataset_id", ctx.datasetId).in("id", batch.map((c) => c.rowId as string));
      if (error) fail("delete rows", error, done.length > 0);
      done.push(...batch);
    }
  }
}

async function recordChange(
  supabase: Db,
  args: { ownerId: string; datasetId: string; actor: ChangeActor; kind: ChangeKind; summary: string; affected: number; changes: StoredChange[] },
): Promise<string> {
  const { data, error } = await supabase
    .from("dataset_changes")
    .insert({
      dataset_id: args.datasetId,
      owner_id: args.ownerId,
      actor: args.actor,
      kind: args.kind,
      summary: args.summary.slice(0, 500),
      affected: args.affected,
      changes: args.changes,
    })
    .select("id")
    .single<{ id: string }>();
  if (error || !data) fail("record change", error);
  return data.id;
}

export type ApplyArgs = {
  ownerId: string;
  datasetId: string;
  plan: ActionPlan;
  actor: "user" | "assistant";
  summary?: string;
  /** The preview's fingerprint. When given, the change is applied only if it would still do exactly what the preview showed. */
  expectFingerprint?: string;
} & Preloaded;
export type ApplyResult = { changeId: string; affected: number; changes: StoredChange[] };

/**
 * Validate, re-evaluate on the current rows, write in batches and log one
 * change record with the exact row ids and before/after values.
 *
 * Safety: the plan is validated again here (never trust the caller); rows that
 * already hold the requested values are skipped; if a batch fails midway, what
 * was written is still logged (so it can be undone) before the error is raised;
 * if logging fails, the writes are reverted.
 */
async function applySchemaPlan(supabase: Db, args: ApplyArgs, dataset: DatasetSummary, plan: SchemaActionPlan): Promise<ApplyResult> {
  if (args.expectFingerprint !== undefined && args.expectFingerprint !== fingerprintOf(plan, dataset, [])) throw new StalePreviewError();
  const before = dataset.columns;
  const next =
    plan.kind === "add_column"
      ? [...before, plan.column]
      : plan.kind === "rename_column"
        ? before.map((c) => (c.key === plan.column ? { ...c, label: plan.label } : c))
        : before.filter((c) => c.key !== plan.column);
  const ctx = { ownerId: args.ownerId, datasetId: args.datasetId };
  await updateDataset(supabase, { ...ctx, columns: next });
  const changes: StoredChange[] = [{ rowId: SCHEMA_ROW_ID, before: { columns: JSON.stringify(before) }, after: { columns: JSON.stringify(next) } }];
  const summary = args.summary?.trim() || describeAction(plan, dataset.rowCount, before);
  try {
    const changeId = await recordChange(supabase, { ...ctx, actor: args.actor, kind: "update", summary, affected: dataset.rowCount, changes });
    return { changeId, affected: dataset.rowCount, changes };
  } catch (e) {
    // Without a log entry there would be no Undo, so put the columns back.
    await updateDataset(supabase, { ...ctx, columns: before }).catch(() => undefined);
    throw e;
  }
}

export async function applyActionDetailed(supabase: Db, args: ApplyArgs): Promise<ApplyResult> {
  const { dataset, plan } = await validated(supabase, args.datasetId, args.plan, args.dataset);
  if (isSchemaPlan(plan)) return applySchemaPlan(supabase, args, dataset, plan);
  const rows = await rowsForPlan(supabase, dataset, plan, args.rows);
  let nextPosition = nextPositionOf(rows);
  if (plan.kind === "insert") {
    const context = await insertContext(supabase, args.datasetId);
    nextPosition = context.nextPosition;
    assertCapacity(plan, context.count, args.rowLimit ?? (await rowLimitFor(supabase, args.ownerId)));
  }

  const changes = planChanges(plan, rows, dataset.columns, { nextPosition, newId: () => randomUUID() });
  if (args.expectFingerprint !== undefined && args.expectFingerprint !== fingerprintOf(plan, dataset, changes)) throw new StalePreviewError();
  if (changes.length === 0) throw new NothingToChangeError();

  const ctx = { ownerId: args.ownerId, datasetId: args.datasetId };
  const summary = args.summary?.trim() || describeAction(plan, changes.length, dataset.columns);
  const done: StoredChange[] = [];
  try {
    await writeChanges(supabase, ctx, plan.kind, changes, done);
  } catch (e) {
    if (done.length > 0) {
      // Partial write: keep the log truthful so the user can undo what did happen.
      try {
        await recordChange(supabase, { ...ctx, actor: args.actor, kind: plan.kind, summary: `${summary} (partly applied)`, affected: done.length, changes: done });
      } catch {
        await revert(supabase, ctx, invertChanges(plan.kind, done));
      }
      await refreshRowCount(supabase, args.datasetId).catch(() => undefined);
    }
    throw e;
  }

  let changeId: string;
  try {
    changeId = await recordChange(supabase, { ...ctx, actor: args.actor, kind: plan.kind, summary, affected: changes.length, changes });
  } catch (e) {
    await revert(supabase, ctx, invertChanges(plan.kind, changes));
    await refreshRowCount(supabase, args.datasetId).catch(() => undefined);
    throw e;
  }
  // An edit in place cannot change the number of rows, so it skips the count query.
  await refreshRowCount(supabase, args.datasetId, plan.kind === "update" ? dataset.rowCount : undefined);
  return { changeId, affected: changes.length, changes };
}

export async function applyAction(supabase: Db, args: ApplyArgs): Promise<{ changeId: string; affected: number }> {
  const { changeId, affected } = await applyActionDetailed(supabase, args);
  return { changeId, affected };
}

// ---------------------------------------------------------------------------
// Undo
// ---------------------------------------------------------------------------

/** Write the inverse of a change. Returns how many rows were actually put back. */
async function revert(supabase: Db, ctx: { ownerId: string; datasetId: string }, ops: UndoOps): Promise<number> {
  let affected = 0;

  for (const ids of chunk(ops.deleteIds, DELETE_BATCH)) {
    const { data, error } = await supabase.from("dataset_rows").delete().eq("dataset_id", ctx.datasetId).in("id", ids).select("id");
    if (error) fail("undo delete rows", error, affected > 0);
    affected += data?.length ?? 0;
  }

  if (ops.insert.length > 0) {
    const existing = await loadAllRows(supabase, ctx.datasetId);
    let next = nextPositionOf(existing);
    const present = new Set(existing.map((r) => r.id));
    const toInsert = ops.insert.filter((r) => !present.has(r.id));
    for (const batch of chunk(toInsert, INSERT_BATCH)) {
      const { error } = await supabase.from("dataset_rows").insert(
        batch.map((r) => ({ id: r.id, dataset_id: ctx.datasetId, owner_id: ctx.ownerId, position: r.position ?? next++, data: r.data })),
      );
      if (error) fail("undo re-insert rows", error, affected > 0);
      affected += batch.length;
    }
  }

  if (ops.restore.length > 0) {
    // Only rows that still exist are restored; a row deleted since stays deleted.
    const existing = new Map<string, number>();
    for (const ids of chunk(ops.restore.map((r) => r.id), DELETE_BATCH)) {
      const { data, error } = await supabase.from("dataset_rows").select("id, position").eq("dataset_id", ctx.datasetId).in("id", ids);
      if (error) fail("undo lookup", error, affected > 0);
      for (const r of (data ?? []) as { id: string; position: number }[]) existing.set(r.id, r.position);
    }
    const toRestore = ops.restore.filter((r) => existing.has(r.id));
    for (const batch of chunk(toRestore, UPSERT_BATCH)) {
      const { error } = await supabase.from("dataset_rows").upsert(
        batch.map((r) => ({ id: r.id, dataset_id: ctx.datasetId, owner_id: ctx.ownerId, position: existing.get(r.id) ?? 0, data: r.data })),
        { onConflict: "id" },
      );
      if (error) fail("undo restore rows", error, affected > 0);
      affected += batch.length;
    }
  }
  return affected;
}

type ChangeDbRow = {
  id: string;
  kind: ChangeKind;
  summary: string;
  changes: unknown;
  undone_at: string | null;
};

/**
 * Undo a recorded change. See changes.ts for the exact semantics. A change can
 * be undone once: the claim on `undone_at` is atomic (conditional update), so a
 * double click or two tabs cannot undo it twice.
 */
export async function undoChange(
  supabase: Db,
  args: { ownerId: string; datasetId: string; changeId: string },
): Promise<{ changeId: string; affected: number }> {
  if (!isUuid(args.changeId) || !isUuid(args.datasetId)) throw new NotFoundError("We couldn't find that change.");
  const { data: original, error } = await supabase
    .from("dataset_changes")
    .select("id, kind, summary, changes, undone_at")
    .eq("id", args.changeId)
    .eq("dataset_id", args.datasetId)
    .maybeSingle<ChangeDbRow>();
  if (error) fail("load change", error);
  if (!original) throw new NotFoundError("We couldn't find that change.");
  if (original.kind === "import" || original.kind === "undo") throw new NotUndoableError();
  if (original.undone_at) throw new AlreadyUndoneError();

  const { data: claimed, error: claimError } = await supabase
    .from("dataset_changes")
    .update({ undone_at: new Date().toISOString() })
    .eq("id", args.changeId)
    .is("undone_at", null)
    .select("id");
  if (claimError) fail("claim change", claimError);
  if (!claimed || claimed.length === 0) throw new AlreadyUndoneError();

  const stored = parseStoredChanges(original.changes);
  const ctx = { ownerId: args.ownerId, datasetId: args.datasetId };

  if (isSchemaChange(stored)) {
    // A column change: put the previous column list back (the values were never removed from the rows).
    let previous: Column[] = [];
    try {
      previous = parseColumns(JSON.parse(String(stored[0].before?.columns ?? "[]")));
    } catch {
      previous = [];
    }
    try {
      if (previous.length === 0) throw new NotUndoableError();
      await updateDataset(supabase, { ...ctx, columns: previous });
    } catch (e) {
      await supabase.from("dataset_changes").update({ undone_at: null }).eq("id", args.changeId);
      throw e;
    }
    const current = await getDataset(supabase, args.datasetId);
    const rowCount = current?.rowCount ?? 0;
    try {
      const undoId = await recordChange(supabase, { ...ctx, actor: "user", kind: "undo", summary: `Undid: ${original.summary}`, affected: rowCount, changes: swapChanges(stored) });
      return { changeId: undoId, affected: rowCount };
    } catch (e) {
      console.error("[undoChange] could not log undo", e instanceof Error ? e.message : e);
      return { changeId: args.changeId, affected: rowCount };
    }
  }

  const ops = invertChanges(original.kind, stored);

  let affected: number;
  try {
    affected = await revert(supabase, ctx, ops);
  } catch (e) {
    await supabase.from("dataset_changes").update({ undone_at: null }).eq("id", args.changeId);
    throw e;
  }
  await refreshRowCount(supabase, args.datasetId);

  try {
    const undoId = await recordChange(supabase, {
      ...ctx,
      actor: "user",
      kind: "undo",
      summary: `Undid: ${original.summary}`,
      affected: Math.max(affected, 0),
      changes: swapChanges(stored),
    });
    return { changeId: undoId, affected };
  } catch (e) {
    // The undo itself worked; only its log entry failed.
    console.error("[undoChange] could not log undo", e instanceof Error ? e.message : e);
    return { changeId: args.changeId, affected };
  }
}

export async function listChanges(supabase: Db, datasetId: string, limit: number): Promise<ChangeRecord[]> {
  const { data, error } = await supabase
    .from("dataset_changes")
    .select("id, actor, kind, summary, affected, created_at, undone_at")
    .eq("dataset_id", datasetId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("listChanges", error);
  return ((data ?? []) as { id: string; actor: ChangeActor; kind: ChangeKind; summary: string; affected: number; created_at: string; undone_at: string | null }[]).map((r) => ({
    id: r.id,
    actor: r.actor,
    kind: r.kind,
    summary: r.summary,
    affected: r.affected,
    createdAt: r.created_at,
    undoneAt: r.undone_at,
  }));
}
