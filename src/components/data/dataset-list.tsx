"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DatasetSummary } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { exportUrl } from "./api";
import { DeleteDatasetDialog, RenameDatasetDialog } from "./dataset-dialogs";
import { pluralize, relativeTime } from "./format";
import { datasetPath } from "@/lib/data/slug";

export function DatasetList({
  datasets,
  onRenamed,
  onDeleted,
}: {
  datasets: DatasetSummary[];
  onRenamed: (dataset: DatasetSummary) => void;
  onDeleted: (id: string) => void;
}) {
  const [renaming, setRenaming] = useState<DatasetSummary | null>(null);
  const [deleting, setDeleting] = useState<DatasetSummary | null>(null);

  return (
    <>
      <ul aria-label="Your spreadsheets" className="divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        {datasets.map((dataset) => (
          <li key={dataset.id}>
            <DatasetRow dataset={dataset} onRename={() => setRenaming(dataset)} onDelete={() => setDeleting(dataset)} />
          </li>
        ))}
      </ul>
      <RenameDatasetDialog dataset={renaming} onOpenChange={(open) => (open ? undefined : setRenaming(null))} onRenamed={onRenamed} />
      <DeleteDatasetDialog dataset={deleting} onOpenChange={(open) => (open ? undefined : setDeleting(null))} onDeleted={onDeleted} />
    </>
  );
}

function DatasetRow({
  dataset,
  onRename,
  onDelete,
}: {
  dataset: DatasetSummary;
  onRename: () => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const href = datasetPath(dataset.slug);
  return (
    <div className="relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
      <span className="hidden size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary sm:grid">
        <FileSpreadsheet aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={href}
          className="block truncate rounded text-sm font-medium text-foreground outline-none after:absolute after:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          {dataset.name}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          {dataset.sourceFilename ? `${dataset.sourceFilename} · ` : "Sample data · "}
          <span className="tabular-nums">
            {pluralize(dataset.rowCount, "row")} × {pluralize(dataset.columns.length, "column")}
          </span>
        </p>
        <p className="text-xs text-muted-foreground sm:hidden">Updated {relativeTime(dataset.updatedAt)}</p>
      </div>
      <p className="hidden shrink-0 text-sm text-muted-foreground sm:block">Updated {relativeTime(dataset.updatedAt)}</p>
      <Link href={href} className={cn(buttonVariants({ variant: "outline" }), "relative z-10 hidden h-9 sm:inline-flex")}>
        Open
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" aria-label={`Actions for ${dataset.name}`} className="relative z-10 size-11 sm:size-8" />}
        >
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem className="min-h-9" onClick={() => router.push(href)}>
            <FileSpreadsheet aria-hidden="true" />
            Open
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-9" onClick={onRename}>
            <Pencil aria-hidden="true" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-9" render={<a href={exportUrl(dataset.id, "xlsx")} download />}>
            <Download aria-hidden="true" />
            Export to Excel
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-9" render={<a href={exportUrl(dataset.id, "csv")} download />}>
            <Download aria-hidden="true" />
            Export to CSV
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" className="min-h-9" onClick={onDelete}>
            <Trash2 aria-hidden="true" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
