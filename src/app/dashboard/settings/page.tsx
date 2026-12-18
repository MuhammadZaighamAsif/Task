import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/dashboard/page-header";
import { DeleteAccountCard } from "@/components/settings/delete-account-card";
import { PasswordCard } from "@/components/settings/password-card";
import { ProfileCard } from "@/components/settings/profile-card";
import { SessionsCard } from "@/components/settings/sessions-card";
import { WeeklyReportCard } from "@/components/settings/weekly-report-card";
import { getProfileExtras } from "@/lib/billing/profile-extras";
import { getProfile, getViewer } from "@/lib/entitlements";
import { isConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Settings" };

function formatDate(iso: string | null): string {
  return iso ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso)) : "";
}

export default async function SettingsPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest || !viewer.user.email) redirect("/login?next=/dashboard/settings");

  const profile = await getProfile(viewer);
  // Read apart from the plan: if the weekly-report column is missing, the switch just shows as off.
  const extras = await getProfileExtras(viewer.user.id);

  return (
    <div className="space-y-8">
      <PageHeader title="Settings" description="Manage your profile, password and account security." />
      <div className="max-w-3xl space-y-6">
        <ProfileCard
          email={viewer.user.email}
          displayName={profile.displayName}
          createdAt={formatDate(profile.createdAt)}
        />
        {profile.plan === "pro" && !extras.available ? null : (
          <WeeklyReportCard isPro={profile.plan === "pro"} initialEnabled={extras.weeklyReport} />
        )}
        <PasswordCard />
        <SessionsCard />
        <DeleteAccountCard
          email={viewer.user.email}
          available={isConfigured.serviceRole()}
          hasActiveSubscription={profile.plan === "pro"}
        />
      </div>
    </div>
  );
}
