import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { SessionGuard } from "@/components/auth/session-guard";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { Copilot } from "@/components/copilot/copilot";
import { BottomTabBar } from "@/components/dashboard/bottom-tab-bar";
import { CommandPalette } from "@/components/dashboard/command-palette";
import { NewSpreadsheetMenu } from "@/components/dashboard/new-spreadsheet-menu";
import { MobileNav } from "@/components/dashboard/mobile-nav";
import { SidebarCollapseToggle } from "@/components/dashboard/sidebar-collapse-toggle";
import { SectionTitle } from "@/components/dashboard/section-title";
import { SidebarBody } from "@/components/dashboard/sidebar-body";
import { RECENT_LIMIT } from "@/components/dashboard/sidebar-model";
import { SIDEBAR_INIT_SCRIPT } from "@/components/dashboard/sidebar-styles";
import { listDatasets } from "@/components/data/server";
import { siteConfig } from "@/config/site";
import { isAdminEmail } from "@/lib/admin/config";
import { serverEnv } from "@/lib/env";
import { getProfile, getUsageToday, getViewer } from "@/lib/entitlements";
import { NO_INDEX } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

// The signed-in app is private: keep every page of it out of search results.
export const metadata: Metadata = { robots: NO_INDEX };

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) redirect("/login?next=/dashboard");

  // One small indexed query for the sidebar's recent spreadsheets (also feeds the palette and the breadcrumb).
  const supabase = await createClient();
  const [profile, usageToday, recentList] = await Promise.all([
    getProfile(viewer),
    getUsageToday(viewer),
    listDatasets(supabase, RECENT_LIMIT),
  ]);
  const items = siteConfig.appNav;
  const usage = usageToday.npc_message;
  const recent = recentList.datasets.map(({ id, slug, name }) => ({ id, slug, name }));
  const email = viewer.user.email ?? "";
  // Only decides whether the "Admin" link shows. The /admin pages check the allowlist themselves.
  const account = { email, displayName: profile.displayName, isAdmin: isAdminEmail(email, serverEnv.adminEmails()) };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Applies the saved sidebar collapse choice before first paint (see sidebar-collapse.ts). */}
      <script dangerouslySetInnerHTML={{ __html: SIDEBAR_INIT_SCRIPT }} />
      <a
        href="#main-content"
        className="sr-only z-[60] rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <SessionGuard />

      <aside
        aria-label="Sidebar"
        className="fixed inset-y-0 left-0 z-30 hidden w-60 overflow-x-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground motion-safe:transition-[width] motion-safe:duration-200 lg:block lg:in-data-[sidebar=collapsed]:w-16"
      >
        <SidebarBody items={items} plan={profile.plan} usage={usage} recent={recent} account={account} variant="desktop" />
      </aside>

      <div className="flex min-h-screen flex-col motion-safe:transition-[padding] motion-safe:duration-200 lg:pl-60 lg:in-data-[sidebar=collapsed]:pl-16">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-2 backdrop-blur supports-backdrop-filter:bg-background/70 sm:px-4 lg:px-6">
          <MobileNav>
            <SidebarBody items={items} plan={profile.plan} usage={usage} recent={recent} account={account} />
          </MobileNav>
          <SidebarCollapseToggle />
          <div className="min-w-0 flex-1 px-1 sm:px-0">
            <SectionTitle items={items} recent={recent} />
          </div>
          {/* Touch screens get 44px targets; from `lg` up the compact desktop sizes apply. */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <CommandPalette plan={profile.plan} datasets={recent} />
            {/* From `lg` up the sidebar has this button, so the top bar stays quiet. */}
            <NewSpreadsheetMenu compactLabel className="h-11 px-3.5 lg:hidden" />
            {/* Help lives in the sidebar, the palette and the account menu; the theme has its own quick switch. */}
            <div className="hidden items-center gap-1.5 sm:flex">
              <ThemeToggle />
            </div>
            {/* From `lg` up the account menu is at the foot of the sidebar. */}
            <UserMenu className="lg:hidden" email={account.email} displayName={account.displayName} plan={profile.plan} isAdmin={account.isAdmin} />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] outline-none lg:pb-0"
        >
          <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 sm:py-8">{children}</div>
        </main>
      </div>

      <BottomTabBar items={items} />
      <Copilot userId={viewer.user.id} plan={profile.plan} initialUsage={usage} />
    </div>
  );
}
