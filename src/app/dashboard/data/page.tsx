import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DataHome } from "@/components/data/data-home";
import { listDatasets } from "@/components/data/server";
import { getViewer } from "@/lib/entitlements";
import { getPlanLimits } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My data" };

export default async function DataPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) redirect("/login?next=/dashboard/data");

  const supabase = await createClient();
  const { datasets, failed } = await listDatasets(supabase);

  return (
    <DataHome
      initialDatasets={datasets}
      loadFailed={failed}
      plan={viewer.plan}
      datasetLimit={viewer.limits.datasets}
      proDatasetLimit={getPlanLimits("pro").datasets}
    />
  );
}
