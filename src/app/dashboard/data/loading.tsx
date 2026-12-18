import { Skeleton } from "@/components/ui/skeleton";

export default function DataLoading() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading your spreadsheets</span>
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-40" />
      </div>
      <Skeleton className="h-4 w-64" />
      <div className="divide-y divide-border overflow-hidden rounded-xl ring-1 ring-foreground/10">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="hidden size-10 rounded-lg sm:block" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
            <Skeleton className="size-8" />
          </div>
        ))}
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  );
}
