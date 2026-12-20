import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChangeActor, Column, DatasetSummary } from "@/lib/data/types";

type DatasetRow = {
  id: string;
  slug: string;
  name: string;
  source_filename: string | null;
  columns: Column[] | null;
  row_count: number | null;
  created_at: string;
  updated_at: string;
};

function toSummary(row: DatasetRow): DatasetSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    sourceFilename: row.source_filename,
    columns: Array.isArray(row.columns) ? row.columns : [],
    rowCount: row.row_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type DatasetList = {
  datasets: DatasetSummary[];
  /** Total the user owns (can exceed `datasets.length` when a limit was applied). */
  total: number;
  /** True when the query failed (for example before the database is migrated). */
  failed: boolean;
};

/** The signed-in user's datasets, most recently updated first. RLS scopes the query to the owner. */
export async function listDatasets(supabase: SupabaseClient, limit?: number): Promise<DatasetList> {
  let query = supabase
    .from("datasets")
    .select("id, slug, name, source_filename, columns, row_count, created_at, updated_at", { count: "exact" })
    .order("updated_at", { ascending: false });
  if (limit) query = query.limit(limit);
  const { data, error, count } = await query.returns<DatasetRow[]>();
  if (error || !data) return { datasets: [], total: 0, failed: true };
  return { datasets: data.map(toSummary), total: count ?? data.length, failed: false };
}

/**
 * Marks the spreadsheets that are tabs of a workbook, so My data can show them together. Tabs are a convenience:
 * if the workbook columns cannot be read (the database is not migrated yet) the list is returned as it was.
 */
export async function attachWorkbooks(supabase: SupabaseClient, datasets: DatasetSummary[]): Promise<DatasetSummary[]> {
  if (datasets.length === 0) return datasets;
  const { data, error } = await supabase
    .from("datasets")
    .select("id, workbook_id, tab_name, tab_position")
    .not("workbook_id", "is", null)
    .returns<{ id: string; workbook_id: string; tab_name: string | null; tab_position: number | null }[]>();
  if (error || !data || data.length === 0) return datasets;
  const byId = new Map(data.map((row) => [row.id, row]));
  return datasets.map((dataset) => {
    const row = byId.get(dataset.id);
    return row ? { ...dataset, workbook: { id: row.workbook_id, tabName: row.tab_name?.trim() || dataset.name, position: row.tab_position ?? 0 } } : dataset;
  });
}

export type RecentChange = {
  id: string;
  datasetId: string;
  datasetName: string | null;
  /** The dataset's URL name, or null if it could not be read. */
  datasetSlug: string | null;
  actor: ChangeActor;
  summary: string;
  createdAt: string;
};

type ChangeRow = {
  id: string;
  dataset_id: string;
  actor: ChangeActor;
  summary: string;
  created_at: string;
  datasets: { name: string; slug: string } | { name: string; slug: string }[] | null;
};

/** The latest changes across all of the user's datasets (for the overview's activity card). */
export async function listRecentChanges(
  supabase: SupabaseClient,
  limit = 5,
): Promise<RecentChange[]> {
  const { data, error } = await supabase
    .from("dataset_changes")
    .select("id, dataset_id, actor, summary, created_at, datasets(name, slug)")
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<ChangeRow[]>();
  if (error || !data) return [];
  return data.map((row) => {
    const dataset = Array.isArray(row.datasets) ? row.datasets[0] : row.datasets;
    return {
      id: row.id,
      datasetId: row.dataset_id,
      datasetName: dataset?.name ?? null,
      datasetSlug: dataset?.slug ?? null,
      actor: row.actor,
      summary: row.summary,
      createdAt: row.created_at,
    };
  });
}
