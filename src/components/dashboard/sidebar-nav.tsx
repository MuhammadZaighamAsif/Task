"use client";

import { useId, useMemo } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { findActiveItem, groupNavItems, type AppNavItem } from "./nav";
import { SidebarLink } from "./sidebar-link";

/** Primary app navigation in labelled sections. Highlights the current page and sets `aria-current`. */
export function SidebarNav({ items, collapsible = false }: { items: readonly AppNavItem[]; collapsible?: boolean }) {
  const baseId = useId();
  const pathname = usePathname();
  const active = findActiveItem(pathname, items);
  const groups = useMemo(() => groupNavItems(items), [items]);

  return (
    <nav aria-label="Main" className="flex flex-col gap-4">
      {groups.map((group, index) => {
        const labelId = `${baseId}-group-${index}`;
        return (
          <div key={group.label ?? "main"} role="group" aria-labelledby={group.label ? labelId : undefined} className="flex flex-col gap-0.5">
            {group.label ? (
              <>
                <p
                  id={labelId}
                  className={cn(
                    "px-2.5 pb-1 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase",
                    collapsible && "lg:in-data-[sidebar=collapsed]:hidden",
                  )}
                >
                  {group.label}
                </p>
                {/* Collapsed to icons there is no room for the label; a hairline keeps the sections apart. */}
                {collapsible && index > 0 ? (
                  <span aria-hidden="true" className="mx-2 mb-1 hidden h-px bg-sidebar-border lg:in-data-[sidebar=collapsed]:block" />
                ) : null}
              </>
            ) : null}
            {group.items.map((item) => (
              <SidebarLink
                key={item.href}
                href={item.href}
                label={item.label}
                icon={item.icon}
                active={active?.href === item.href}
                collapsible={collapsible}
              />
            ))}
          </div>
        );
      })}
    </nav>
  );
}
