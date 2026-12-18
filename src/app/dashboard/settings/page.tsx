import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Settings } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { DeleteAccountCard } from "@/components/settings/delete-account-card";
import { PasswordCard } from "@/components/settings/password-card";
import { ProfileCard } from "@/components/settings/profile-card";
import { SessionsCard } from "@/components/settings/sessions-card";
import { SettingsNav } from "@/components/settings/settings-nav";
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

  const showReport = !(profile.plan === "pro" && !extras.available);
  const sections = [
    { id: "profile", label: "Profile" },
    ...(showReport ? [{ id: "report", label: "Weekly report" }] : []),
    { id: "password", label: "Password" },
    { id: "sessions", label: "Sessions" },
    { id: "delete", label: "Delete account" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader icon={Settings} title="Settings" description="Manage your profile, password and account security." />
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
        <SettingsNav sections={sections} />
        <div className="min-w-0 max-w-3xl flex-1 space-y-6">
          <section id="profile" className="scroll-mt-20">
            <ProfileCard
              email={viewer.user.email}
              displayName={profile.displayName}
              createdAt={formatDate(profile.createdAt)}
            />
          </section>
          {showReport ? (
            <section id="report" className="scroll-mt-20">
              <WeeklyReportCard isPro={profile.plan === "pro"} initialEnabled={extras.weeklyReport} />
            </section>
          ) : null}
          <section id="password" className="scroll-mt-20">
            <PasswordCard />
          </section>
          <section id="sessions" className="scroll-mt-20">
            <SessionsCard />
          </section>
          <section id="delete" className="scroll-mt-20">
            <DeleteAccountCard
              email={viewer.user.email}
              available={isConfigured.serviceRole()}
              hasActiveSubscription={profile.plan === "pro"}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
