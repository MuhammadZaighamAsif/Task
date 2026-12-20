"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Download, FileSpreadsheet, FileText, Layers, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DatasetSummary } from "@/lib/data/types";
import { groupDatasets, type ListEntry } from "@/lib/data/workbook";
import { cn } from "@/lib/utils";
import { exportUrl } from "./api";
import { DeleteDatasetDialog, RenameDatasetDialog } from "./dataset-dialogs";
import { pluralize, relativeTime } from "./format";
import { DeleteTabDialog, DeleteWorkbookDialog, RenameTabDialog, type TabTarget } from "./tab-dialogs";
import { datasetPath } from "@/lib/data/slug";

type WorkbookEntry = Extract<ListEntry, { kind: "workbook" }>;

const toTarget = (dataset: DatasetSummary): TabTarget => ({ id: dataset.id, label: dataset.workbook?.tabName ?? dataset.name, rowCount: dataset.rowCount });

export function DatasetList({
  datasets,
  onRenamed,
  onTabRenamed,
  onDeleted,
}: {
  datasets: DatasetSummary[];
  onRenamed: (dataset: DatasetSummary) => void;
  onTabRenamed: (id: string, name: string) => void;
  onDeleted: (id: string) => void;
}) {
  const [renaming, setRenaming] = useState<DatasetSummary | null>(null);
  const [deleting, setDeleting] = useState<DatasetSummary | null>(null);
  const [renamingTab, setRenamingTab] = useState<TabTarget | null>(null);
  const [deletingTab, setDeletingTab] = useState<TabTarget | null>(null);
  const [deletingWorkbook, setDeletingWorkbook] = useState<{ title: string; tabs: TabTarget[] } | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const entries = groupDatasets(datasets);

  function toggle(id: string) {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <>
      <ul aria-label="Your spreadsheets" className="divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        {entries.map((entry) =>
          entry.kind === "sheet" ? (
            <li key={entry.dataset.id}>
              <DatasetRow dataset={entry.dataset} onRename={() => setRenaming(entry.dataset)} onDelete={() => setDeleting(entry.dataset)} />
            </li>
          ) : (
            <li key={entry.id}>
              <WorkbookRow
                entry={entry}
                expanded={open.has(entry.id)}
                onToggle={() => toggle(entry.id)}
                onDeleteWorkbook={() => setDeletingWorkbook({ title: entry.title, tabs: entry.tabs.map(toTarget) })}
              >
                {entry.tabs.map((tab) => (
                  <li key={tab.id}>
                    <DatasetRow dataset={tab} nested onRename={() => setRenamingTab(toTarget(tab))} onDelete={() => setDeletingTab(toTarget(tab))} />
                  </li>
                ))}
              </WorkbookRow>
            </li>
          ),
        )}
      </ul>
      <RenameDatasetDialog dataset={renaming} onOpenChange={(isOpen) => (isOpen ? undefined : setRenaming(null))} onRenamed={onRenamed} />
      <DeleteDatasetDialog dataset={deleting} onOpenChange={(isOpen) => (isOpen ? undefined : setDeleting(null))} onDeleted={onDeleted} />
      <RenameTabDialog tab={renamingTab} onOpenChange={(isOpen) => (isOpen ? undefined : setRenamingTab(null))} onRenamed={onTabRenamed} />
      <DeleteTabDialog tab={deletingTab} onOpenChange={(isOpen) => (isOpen ? undefined : setDeletingTab(null))} onDeleted={onDeleted} />
      <DeleteWorkbookDialog workbook={deletingWorkbook} onOpenChange={(isOpen) => (isOpen ? undefined : setDeletingWorkbook(null))} onDeleted={onDeleted} />
    </>
  );
}

/** A workbook's heading: a row that opens and closes the list of its tabs. */
function WorkbookRow({
  entry,
  expanded,
  onToggle,
  onDeleteWorkbook,
  children,
}: {
  entry: WorkbookEntry;
  expanded: boolean;
  onToggle: () => void;
  onDeleteWorkbook: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const listId = `workbook-${entry.id}`;
  const file = entry.tabs[0]?.sourceFilename;
  return (
    <div>
      <div className="relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
        <span className="hidden size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary sm:grid">
          <Layers aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={listId}
            className="flex w-full min-w-0 items-center gap-1.5 rounded text-left text-sm font-medium text-foreground outline-none after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")} />
            <span className="truncate">{entry.title}</span>
          </button>
          <p className="truncate pl-5.5 text-xs text-muted-foreground">
            {file ? `${file} · ` : ""}
            <span className="tabular-nums">
              {pluralize(entry.tabs.length, "tab")} · {pluralize(entry.rowCount, "row")}
            </span>
          </p>
          <p className="pl-5.5 text-xs text-muted-foreground sm:hidden">Updated {relativeTime(entry.updatedAt)}</p>
        </div>
        <p className="hidden shrink-0 text-sm text-muted-foreground sm:block">Updated {relativeTime(entry.updatedAt)}</p>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon" aria-label={`Actions for ${entry.title}`} className="relative z-10 size-11 sm:size-8" />}
          >
            <MoreHorizontal aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem className="min-h-9" onClick={() => router.push(datasetPath(entry.tabs[0].slug))}>
              <FileSpreadsheet aria-hidden="true" />
              Open first tab
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" className="min-h-9" onClick={onDeleteWorkbook}>
              <Trash2 aria-hidden="true" />
              Delete workbook
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ul id={listId} hidden={!expanded} aria-label={`Tabs of ${entry.title}`} className="divide-y divide-border border-t border-border bg-muted/20">
        {children}
      </ul>
    </div>
  );
}

function DatasetRow({
  dataset,
  nested = false,
  onRename,
  onDelete,
}: {
  dataset: DatasetSummary;
  /** A tab shown under its workbook: it goes by its tab name and the menu renames the tab. */
  nested?: boolean;
  onRename: () => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const href = datasetPath(dataset.slug);
  const title = nested ? (dataset.workbook?.tabName ?? dataset.name) : dataset.name;
  return (
    <div className={cn("relative flex items-center gap-3 py-3 pr-4 transition-colors hover:bg-muted/50", nested ? "pl-9 sm:pl-[4.25rem]" : "pl-4")}>
      {nested ? null : (
        <span className="hidden size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary sm:grid">
          <FileSpreadsheet aria-hidden="true" className="size-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <Link
          href={href}
          className="block truncate rounded text-sm font-medium text-foreground outline-none after:absolute after:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          {title}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          {nested ? null : dataset.sourceFilename ? `${dataset.sourceFilename} · ` : "Sample data · "}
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
          render={<Button variant="ghost" size="icon" aria-label={`Actions for ${title}`} className="relative z-10 size-11 sm:size-8" />}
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
            {nested ? "Rename tab" : "Rename"}
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-9" render={<a href={exportUrl(dataset.id, "xlsx")} download />}>
            <Download aria-hidden="true" />
            Export to Excel
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-9" render={<a href={exportUrl(dataset.id, "csv")} download />}>
            <Download aria-hidden="true" />
            Export to CSV
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-9" render={<a href={exportUrl(dataset.id, "pdf")} download />}>
            <FileText aria-hidden="true" />
            Export to PDF
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" className="min-h-9" onClick={onDelete}>
            <Trash2 aria-hidden="true" />
            {nested ? "Delete tab" : "Delete"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
