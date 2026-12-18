"use client";

import Link from "next/link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Circle } from "lucide-react";
import { NAV_ICONS } from "./nav-icons";
import { useSidebarCollapsed } from "./sidebar-collapse";
import { HIDE_WHEN_COLLAPSED } from "./sidebar-styles";

function NavGlyph({ name, className }: { name: string; className: string }) {
  const Icon = Object.hasOwn(NAV_ICONS, name) ? NAV_ICONS[name] : Circle;
  return <Icon aria-hidden="true" className={className} />;
}

/**
 * One link row in the sidebar: icon, label, an accent bar when active, and a
 * tooltip that only appears while the desktop sidebar is collapsed to icons.
 */
export function SidebarLink({
  href,
  label,
  icon,
  active = false,
  collapsible = false,
}: {
  href: string;
  label: string;
  /** Icon name, resolved by `getNavIcon`. */
  icon: string;
  active?: boolean;
  /** True for the fixed desktop sidebar; the drawer never collapses. */
  collapsible?: boolean;
}) {
  const collapsed = useSidebarCollapsed();

  return (
    <Tooltip disabled={!collapsible || !collapsed}>
      <TooltipTrigger
        render={
          <Link
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group/link relative flex h-11 items-center gap-2.5 rounded-md px-2.5 text-sm outline-none transition-colors lg:h-9",
              "focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none",
              collapsible && "lg:in-data-[sidebar=collapsed]:justify-center lg:in-data-[sidebar=collapsed]:gap-0 lg:in-data-[sidebar=collapsed]:px-0",
              active
                ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                : "font-medium text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
            )}
          />
        }
      >
        {/* The bar marks the current page without relying on colour alone. */}
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1/2 -left-3 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary transition-opacity motion-reduce:transition-none",
            active ? "opacity-100" : "opacity-0",
          )}
        />
        <NavGlyph
          name={icon}
          className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground group-hover/link:text-foreground")}
        />
        <span className={cn("min-w-0 flex-1 truncate", collapsible && HIDE_WHEN_COLLAPSED)}>{label}</span>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
