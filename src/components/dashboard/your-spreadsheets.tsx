import Link from "next/link";
import { FileSpreadsheet, Upload } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { pluralize, relativeTime } from "@/components/data/format";
import { TrySampleButton } from "@/components/data/sample-cards";
import type { DatasetSummary } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { datasetPath } from "@/lib/data/slug";

/** Up to five recent spreadsheets with a link to each, or a teaching empty state. */
export function YourSpreadsheets({
  datasets,
  total,
  atDatasetLimit,
}: {
  datasets: DatasetSummary[];
  total: number;
  atDatasetLimit: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your spreadsheets</CardTitle>
        <CardDescription>
          {total === 0 ? "Nothing here yet." : `${pluralize(total, "spreadsheet")}, most recently updated first.`}
        </CardDescription>
        {total > 0 ? (
          <CardAction>
            <Link
              href="/dashboard/data"
              className="inline-flex min-h-11 items-center rounded px-1 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60 sm:min-h-9"
            >
              View all
            </Link>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {datasets.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-10 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary">
              <FileSpreadsheet aria-hidden="true" className="size-5" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Upload the spreadsheet you use most</p>
              <p className="max-w-sm text-sm text-muted-foreground">Customers, orders, inventory… Drop it in and ask questions about it in plain English.</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link href="/dashboard/data" className={cn(buttonVariants({ size: "lg" }), "h-11 gap-2 sm:h-9")}>
                <Upload aria-hidden="true" />
                Upload a spreadsheet
              </Link>
              <TrySampleButton returnTo="/dashboard" atDatasetLimit={atDatasetLimit} />
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {datasets.map((dataset) => (
              <li key={dataset.id} className="flex items-center gap-3 py-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <FileSpreadsheet aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{dataset.name}</p>
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    {pluralize(dataset.rowCount, "row")} · updated {relativeTime(dataset.updatedAt)}
                  </p>
                </div>
                <Link
                  href={datasetPath(dataset.slug)}
                  aria-label={`Open ${dataset.name}`}
                  className={cn(buttonVariants({ variant: "outline" }), "h-11 sm:h-8")}
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
