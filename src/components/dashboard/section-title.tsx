"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { buildCrumbs, datasetSlugFromPath, type AppNavItem } from "./nav";
import { usePageTitleFor } from "./page-title";
import type { RecentDataset } from "./sidebar-model";

/**
 * Top-bar breadcrumb. Top-level pages show their name; a spreadsheet shows
 * "My data / <name>". The name comes from the page itself (published while it
 * is open, so renames show at once), else from the sidebar's recent list,
 * else a plain "Spreadsheet". On phones only the current page is shown.
 */
export function SectionTitle({ items, recent }: { items: readonly AppNavItem[]; recent: readonly RecentDataset[] }) {
  const pathname = usePathname();
  const slug = datasetSlugFromPath(pathname);
  const name = usePageTitleFor(slug) ?? recent.find((dataset) => dataset.slug === slug)?.name ?? null;
  const crumbs = buildCrumbs(pathname, items, name);

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={crumb.label} className={cn("flex min-w-0 items-center gap-1.5", !last && "max-sm:hidden")}>
              {last ? (
                <span aria-current="page" className="truncate font-semibold text-foreground">
                  {crumb.label}
                </span>
              ) : crumb.href ? (
                <>
                  <Link
                    href={crumb.href}
                    className="rounded text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none"
                  >
                    {crumb.label}
                  </Link>
                  <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                </>
              ) : (
                <span className="text-muted-foreground">{crumb.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
