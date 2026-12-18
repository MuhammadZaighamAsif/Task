import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DatasetManager } from "@/components/data/dataset-manager";
import { datasetPath, isSlug } from "@/lib/data/slug";
import { getDataset, getDatasetBySlug, isUuid, queryRowsPage } from "@/lib/data/store";
import { TABLE_PAGE_SIZE } from "@/lib/data/types";
import { getViewer } from "@/lib/entitlements";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Spreadsheet" };

export default async function DatasetPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) redirect(`/login?next=${encodeURIComponent(datasetPath(slug))}`);

  // Addresses are readable names; an id (an older link, or a table that was just created) is sent to the name.
  const byId = isUuid(slug);
  if (!byId && !isSlug(slug)) notFound();

  const supabase = await createClient();
  const dataset = byId ? await getDataset(supabase, slug) : await getDatasetBySlug(supabase, slug);
  if (!dataset) notFound();
  if (byId) redirect(datasetPath(dataset.slug));

  // A failed first-page read is not fatal: the table fetches its rows itself.
  const firstPage = await queryRowsPage(supabase, { datasetId: dataset.id, offset: 0, limit: TABLE_PAGE_SIZE }).catch(() => null);

  return (
    <DatasetManager
      dataset={dataset}
      plan={viewer.plan}
      initialRows={firstPage ? { rows: firstPage.rows, total: firstPage.total, pageSize: TABLE_PAGE_SIZE } : undefined}
    />
  );
}
