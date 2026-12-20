"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { carriedFullscreen } from "./fullscreen-carry";

const noopSubscribe = () => () => undefined;

/**
 * What shows while a spreadsheet page loads. When the reader moved here from another tab in full screen, it
 * covers the whole window the way the sheet will, so the sidebar does not flash between the two tabs.
 */
export function SheetLoading() {
  const covering = useSyncExternalStore(noopSubscribe, carriedFullscreen, () => false);

  // Hide the round assistant button under the cover too, as the sheet itself does in full screen.
  useEffect(() => {
    if (!covering) return;
    document.documentElement.dataset.sheetFullscreen = "";
    return () => {
      delete document.documentElement.dataset.sheetFullscreen;
    };
  }, [covering]);

  const body = (
    <div className="flex flex-col gap-4" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading your spreadsheet</span>
      <div className="flex flex-col gap-4 border-b border-border pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-9 flex-1" />
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-24" />
      </div>
      <div className="overflow-hidden rounded-xl ring-1 ring-foreground/10">
        <Skeleton className="h-10 w-full rounded-none" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="border-t border-border px-3 py-3">
            <Skeleton className="h-4 w-full max-w-md" />
          </div>
        ))}
      </div>
    </div>
  );

  return covering ? <div className="fixed inset-0 z-40 overflow-hidden bg-background p-3 sm:p-4">{body}</div> : body;
}
