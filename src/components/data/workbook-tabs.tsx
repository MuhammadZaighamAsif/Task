"use client";

import Link from "next/link";
import { datasetPath } from "@/lib/data/slug";
import type { WorkbookTab } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { carryFullscreen, inFullscreen } from "./fullscreen-carry";

/**
 * The tabs of a workbook that was imported with several sheets, like the tabs at the bottom of Google Sheets:
 * one click moves to another sheet of the same file. Nothing is shown for an ordinary spreadsheet.
 */
export function WorkbookTabs({ tabs, currentId }: { tabs: readonly WorkbookTab[]; currentId: string }) {
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="Sheets in this workbook" className="-mt-1 min-w-0">
      <ul className="flex min-w-0 items-end gap-1 overflow-x-auto border-b border-border pb-px [scrollbar-width:thin]">
        {tabs.map((tab) => {
          const current = tab.id === currentId;
          return (
            <li key={tab.id} className="shrink-0">
              <Link
                href={datasetPath(tab.slug)}
                aria-current={current ? "page" : undefined}
                // A tab is another page: keep the reader in full screen if they are in it.
                onClick={() => {
                  if (!current && inFullscreen()) carryFullscreen();
                }}
                title={`${tab.label} · ${tab.rowCount.toLocaleString("en-US")} ${tab.rowCount === 1 ? "row" : "rows"}`}
                className={cn(
                  "inline-flex min-h-11 max-w-56 items-center rounded-t-lg border border-b-0 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60 sm:min-h-9",
                  current
                    ? "border-border bg-card font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span className="truncate">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
