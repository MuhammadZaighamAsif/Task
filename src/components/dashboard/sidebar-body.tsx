import Link from "next/link";
import { LogoMark } from "@/components/layout/logo";
import { siteConfig } from "@/config/site";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";
import type { AppNavItem } from "./nav";
import { NewSpreadsheetMenu } from "./new-spreadsheet-menu";
import { SidebarLink } from "./sidebar-link";
import type { RecentDataset } from "./sidebar-model";
import { SidebarNav } from "./sidebar-nav";
import { SidebarAccount } from "./sidebar-account";
import { SidebarPlan } from "./sidebar-plan";
import { SidebarRecent } from "./sidebar-recent";
import { HIDE_WHEN_COLLAPSED } from "./sidebar-styles";

/**
 * Shared sidebar contents. The fixed desktop sidebar (`variant="desktop"`) can
 * collapse to icons; the mobile drawer (`variant="drawer"`) never does.
 */
export function SidebarBody({
  items,
  plan,
  usage,
  recent,
  account,
  variant = "drawer",
}: {
  items: readonly AppNavItem[];
  plan: Plan;
  /** Today's AI messages, already loaded by the layout. */
  usage: { used: number; max: number };
  recent: readonly RecentDataset[];
  /** The signed-in person, shown at the foot with their account menu. */
  account: { email: string; displayName: string | null; isAdmin?: boolean };
  variant?: "desktop" | "drawer";
}) {
  const collapsible = variant === "desktop";

  return (
    <div className="flex h-full flex-col">
      {/* Same height as the top bar so the two borders line up. */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-sidebar-border px-5",
          collapsible && "lg:in-data-[sidebar=collapsed]:justify-center lg:in-data-[sidebar=collapsed]:px-0",
        )}
      >
        <Link
          href="/dashboard"
          aria-label={`${siteConfig.name} dashboard`}
          className="inline-flex items-center gap-2 rounded-md text-base font-semibold tracking-tight text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <LogoMark className="size-7" />
          <span className={cn(collapsible && HIDE_WHEN_COLLAPSED)}>{siteConfig.name}</span>
        </Link>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-3 py-4">
        <NewSpreadsheetMenu
          collapsible={collapsible}
          className={cn(
            "h-11 w-full justify-center lg:h-9",
            collapsible && "lg:in-data-[sidebar=collapsed]:px-0",
          )}
        />
        <SidebarNav items={items} collapsible={collapsible} />
        <SidebarRecent datasets={recent} collapsible={collapsible} />
      </div>

      <div className="flex shrink-0 flex-col gap-2 border-t border-sidebar-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <SidebarPlan key={`${usage.used}/${usage.max}`} plan={plan} usage={usage} collapsible={collapsible} />
        <div className="flex flex-col gap-0.5">
          <SidebarLink href={siteConfig.help.href} label="Help & support" icon="LifeBuoy" collapsible={collapsible} />
        </div>
        <div className="border-t border-sidebar-border pt-2">
          <SidebarAccount email={account.email} displayName={account.displayName} plan={plan} collapsible={collapsible} isAdmin={account.isAdmin} />
        </div>
      </div>
    </div>
  );
}
