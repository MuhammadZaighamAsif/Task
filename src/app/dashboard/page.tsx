import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { OverviewHero } from "@/components/dashboard/overview-hero";
import { buildChecklist, isAllSet } from "@/components/dashboard/checklist";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { ChecklistCard } from "@/components/dashboard/checklist-card";
import { firstName } from "@/components/dashboard/format";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { StatCards } from "@/components/dashboard/stat-cards";
import { UpgradeBanner } from "@/components/dashboard/upgrade-banner";
import { UpgradedToast } from "@/components/paywall/upgraded-toast";
import { UsageChart } from "@/components/dashboard/usage-chart";
import { buildUsageSeries, lastDays, type UsageRow } from "@/components/dashboard/usage-series";
import { WelcomeCard } from "@/components/dashboard/welcome-card";
import { YourSpreadsheets } from "@/components/dashboard/your-spreadsheets";
import { listDatasets, listRecentChanges } from "@/components/data/server";
import { siteConfig } from "@/config/site";
import { getProfile, getUsageToday, getViewer } from "@/lib/entitlements";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

export default async function DashboardPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) redirect("/login?next=/dashboard");

  const now = new Date();
  const [firstDay] = lastDays(now, 7);
  const supabase = await createClient();

  const [profile, usage, weekRows, lifetime, spreadsheets, recentChanges] = await Promise.all([
    getProfile(viewer),
    getUsageToday(viewer),
    supabase
      .from("usage_counters")
      .select("day, count")
      .eq("user_id", viewer.user.id)
      .gte("day", firstDay)
      .returns<UsageRow[]>(),
    supabase
      .from("usage_counters")
      .select("day", { count: "exact", head: true })
      .eq("user_id", viewer.user.id)
      .gt("count", 0),
    listDatasets(supabase, 5),
    listRecentChanges(supabase, 5),
  ]);

  const series = buildUsageSeries(weekRows.data ?? [], now, 7);
  const hasUsage = (lifetime.count ?? 0) > 0 || series.some((d) => d.total > 0) || spreadsheets.total > 0;
  const checklist = buildChecklist({ displayName: profile.displayName, plan: profile.plan, hasUsage });
  const allSet = isAllSet(checklist);
  const name = firstName(profile.displayName);
  const { primaryAction } = siteConfig;
  const actionButton = "h-11 flex-1 sm:h-9 sm:flex-none";

  return (
    <div className="flex flex-col gap-6">
      <UpgradedToast />
      <OverviewHero
        title={`${hasUsage ? "Welcome back" : "Welcome"}${name ? `, ${name}` : ""}`}
        description="Open a spreadsheet, ask the assistant a question, or check how much of today's allowance is left."
        plan={profile.plan}
        now={now}
        actions={
          <>
            {/* The quick-start cards below already offer "upload"; once there are sheets, the banner leads to them. */}
            <Link
              href={spreadsheets.total > 0 ? "/dashboard/data" : primaryAction.href}
              className={cn(buttonVariants({ size: "lg" }), actionButton)}
            >
              {spreadsheets.total > 0 ? "Open my spreadsheets" : primaryAction.label}
            </Link>
            {/* Free accounts get one upgrade offer, the banner lower down: not a button here as well. */}
            {profile.plan === "pro" ? (
              <Link href="/dashboard/billing" className={cn(buttonVariants({ variant: "outline", size: "lg" }), actionButton, "bg-card")}>
                Billing
              </Link>
            ) : null}
          </>
        }
      />

      {hasUsage ? null : <WelcomeCard />}

      {/* With sheets, they come first and the quick-start cards step aside (the header has "New spreadsheet"). */}
      {spreadsheets.total > 0 ? null : <QuickActions />}

      <YourSpreadsheets
        datasets={spreadsheets.datasets}
        total={spreadsheets.total}
        atDatasetLimit={spreadsheets.total >= viewer.limits.datasets}
      />

      <StatCards plan={profile.plan} planRenewsAt={profile.planRenewsAt} usage={usage} />

      {allSet ? (
        <>
          <ChecklistCard checklist={checklist} />
          <UsageChart series={series} />
        </>
      ) : (
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <UsageChart series={series} />
          </div>
          <div className="lg:col-span-2">
            <ChecklistCard checklist={checklist} />
          </div>
        </div>
      )}

      {profile.plan === "free" ? <UpgradeBanner /> : null}

      <RecentActivity changes={recentChanges} />
    </div>
  );
}
