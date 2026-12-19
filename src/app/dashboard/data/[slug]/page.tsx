import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DatasetManager } from "@/components/data/dataset-manager";
import { datasetPath, isSlug } from "@/lib/data/slug";
import { getDataset, getDatasetBySlug, isUuid, listWorkbookTabs, queryRowsPage } from "@/lib/data/store";
import { TABLE_PAGE_SIZE } from "@/lib/data/types";
import { getViewer } from "@/lib/entitlements";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Spreadsheet" };

export default async function DatasetPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Addresses are readable names; an id (an older link, or a table that was just created) is sent to the name.
  const byId = isUuid(slug);
  if (!byId && !isSlug(slug)) notFound();

  // The plan lookup and the dataset lookup are independent, so they run together.
  const supabase = await createClient();
  const [viewer, dataset] = await Promise.all([
    getViewer(),
    byId ? getDataset(supabase, slug) : getDatasetBySlug(supabase, slug),
  ]);
  if (!viewer || viewer.isGuest) redirect(`/login?next=${encodeURIComponent(datasetPath(slug))}`);
  if (!dataset) notFound();
  if (byId) redirect(datasetPath(dataset.slug));

  // A failed first-page read is not fatal: the table fetches its rows itself.
  // The tabs of its workbook (if it has one) are read alongside.
  const [firstPage, tabs] = await Promise.all([
    queryRowsPage(supabase, { datasetId: dataset.id, offset: 0, limit: TABLE_PAGE_SIZE }).catch(() => null),
    listWorkbookTabs(supabase, dataset.id).catch(() => []),
  ]);

  return (
    <DatasetManager
      dataset={dataset}
      plan={viewer.plan}
      tabs={tabs}
      initialRows={firstPage ? { rows: firstPage.rows, total: firstPage.total, pageSize: TABLE_PAGE_SIZE } : undefined}
    />
  );
}
