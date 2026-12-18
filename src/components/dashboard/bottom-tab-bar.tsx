"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { findActiveItem, type AppNavItem } from "./nav";
import { getNavIcon } from "./nav-icons";

/**
 * Primary navigation on phones and small tablets: a fixed bar at the bottom of
 * the screen, within thumb reach. Hidden from `lg` up, where the sidebar takes over.
 * It is 4rem tall (plus the safe area): the floating assistant button is placed
 * relative to that height, so keep the two in step.
 */
export function BottomTabBar({ items }: { items: readonly AppNavItem[] }) {
  const pathname = usePathname();
  const active = findActiveItem(pathname, items);

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-background/80 print:hidden lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {items.map((item) => {
          const Icon = getNavIcon(item.icon);
          const isActive = active?.href === item.href;
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex h-16 touch-manipulation flex-col items-center justify-center gap-1 px-1 text-[0.7rem] leading-none outline-none transition-colors motion-reduce:transition-none",
                  "focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60",
                  isActive ? "font-semibold text-foreground" : "font-medium text-muted-foreground active:text-foreground",
                )}
              >
                {/* The bar above the icon marks the current page without relying on colour. */}
                <span
                  aria-hidden="true"
                  className={cn("absolute top-0 h-0.5 w-10 rounded-full", isActive ? "bg-primary" : "bg-transparent")}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid h-7 w-14 place-items-center rounded-full transition-colors motion-reduce:transition-none",
                    isActive ? "bg-primary/12 text-primary" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5 shrink-0" />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
