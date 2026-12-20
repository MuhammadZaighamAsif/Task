"use client";

import { ChevronsUpDown } from "lucide-react";
import { AccountAvatar, AccountMenuItems, accountName } from "@/components/layout/account-menu";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { useSidebarCollapsed } from "./sidebar-collapse";

/**
 * The signed-in person at the foot of the sidebar: avatar, name and plan, opening the same account
 * menu as the top bar (settings, billing, theme, sign out). Collapsed to icons it is just the avatar.
 */
export function SidebarAccount({
  email,
  displayName,
  plan,
  collapsible = false,
  isAdmin = false,
}: {
  email: string;
  displayName: string | null;
  plan: Plan;
  collapsible?: boolean;
  isAdmin?: boolean;
}) {
  const collapsed = useSidebarCollapsed() && collapsible;
  const name = accountName(displayName, email);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={`Account menu for ${name}`}
            className={cn(
              "flex h-12 w-full items-center gap-2.5 rounded-md px-2 text-left outline-none transition-colors hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-ring/60 data-popup-open:bg-sidebar-accent motion-reduce:transition-none",
              collapsible && "lg:in-data-[sidebar=collapsed]:justify-center lg:in-data-[sidebar=collapsed]:px-0",
            )}
          />
        }
      >
        <AccountAvatar displayName={displayName} email={email} />
        <span className={cn("min-w-0 flex-1", collapsible && "lg:in-data-[sidebar=collapsed]:hidden")}>
          <span className="block truncate text-sm leading-tight font-medium text-foreground">{name}</span>
          <span className="block truncate text-xs leading-tight text-muted-foreground">{plan === "pro" ? "Pro plan" : "Free plan"}</span>
        </span>
        <ChevronsUpDown
          aria-hidden="true"
          className={cn("size-4 shrink-0 text-muted-foreground", collapsible && "lg:in-data-[sidebar=collapsed]:hidden")}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={collapsed ? "right" : "top"} align={collapsed ? "end" : "start"} sideOffset={8} className="w-64">
        <AccountMenuItems email={email} displayName={displayName} plan={plan} inApp isAdmin={isAdmin} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
