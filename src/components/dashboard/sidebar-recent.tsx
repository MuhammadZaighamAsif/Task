"use client";

import { useEffect, useId } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Table2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { datasetSlugFromPath } from "./nav";
import { usePageTitleFor } from "./page-title";
import { recentStaleKey, staleKeySlug, type RecentDataset } from "./sidebar-model";

/** Stale situations already refreshed for. Module-level so the desktop sidebar and the drawer do not both refresh. */
const refreshed = new Set<string>();

/**
 * The latest spreadsheets, linking straight to each one. The list is read by
 * the layout, which does not re-render on client navigation, so after a
 * spreadsheet is created or renamed (the open one is missing or has another
 * name) this asks the router to refresh once. Deleting refreshes from the
 * My data page, which already calls `router.refresh()`.
 */
export function SidebarRecent({ datasets, collapsible = false }: { datasets: readonly RecentDataset[]; collapsible?: boolean }) {
  const headingId = useId();
  const pathname = usePathname();
  const router = useRouter();
  const slug = datasetSlugFromPath(pathname);
  const openName = usePageTitleFor(slug);
  const staleKey = recentStaleKey(pathname, datasets, openName);

  useEffect(() => {
    if (staleKey) {
      if (refreshed.has(staleKey)) return;
      refreshed.add(staleKey);
      router.refresh();
      return;
    }
    // Fresh again: allow the next create/rename of this address to refresh.
    if (slug) for (const key of refreshed) if (staleKeySlug(key) === slug) refreshed.delete(key);
  }, [staleKey, slug, router]);

  if (datasets.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className={cn("flex flex-col gap-0.5", collapsible && "lg:in-data-[sidebar=collapsed]:hidden")}>
      <h2 id={headingId} className="px-2.5 pb-1 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase">
        Recent spreadsheets
      </h2>
      <ul className="flex flex-col gap-0.5">
        {datasets.map((dataset) => {
          const isActive = dataset.slug === slug;
          return (
            <li key={dataset.id}>
              <Link
                href={`/dashboard/data/${dataset.slug}`}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group/recent relative flex h-11 items-center gap-2.5 rounded-md px-2.5 text-sm outline-none transition-colors lg:h-8",
                  "focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none",
                  isActive
                    ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("absolute top-1/2 -left-3 h-4 w-1 -translate-y-1/2 rounded-r-full bg-primary", isActive ? "opacity-100" : "opacity-0")}
                />
                <Table2 aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{dataset.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
