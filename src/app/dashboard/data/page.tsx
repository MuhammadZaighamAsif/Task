import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DataHome } from "@/components/data/data-home";
import { attachWorkbooks, listDatasets } from "@/components/data/server";
import { getUsageToday, getViewer } from "@/lib/entitlements";
import { getPlanLimits } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My data" };

export default async function DataPage({ searchParams }: PageProps<"/dashboard/data">) {
  // The plan lookup and the list of spreadsheets do not depend on each other, so they run together.
  const supabase = await createClient();
  const [viewer, { datasets, failed }, query] = await Promise.all([getViewer(), listDatasets(supabase), searchParams]);
  if (!viewer || viewer.isGuest) redirect("/login?next=/dashboard/data");
  const imports = (await getUsageToday(viewer)).regeneration;

  return (
    <DataHome
      initialDatasets={await attachWorkbooks(supabase, datasets)}
      loadFailed={failed}
      plan={viewer.plan}
      openFirst={query.new === "blank" || query.new === "link" ? query.new : undefined}
      datasetLimit={viewer.limits.datasets}
      proDatasetLimit={getPlanLimits("pro").datasets}
      importsLeft={Math.max(0, imports.max - imports.used)}
    />
  );
}
