"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronLeft,
  Download,
  History,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  SearchX,
  Stethoscope,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useUpgradePrompt } from "@/components/paywall/use-upgrade-prompt";
import type {
  ActionPlan,
  ActionPreview,
  CellValue,
  Column,
  ColumnType,
  DataRow,
  DatasetSummary,
  HealthIssue,
  HealthReport,
  RowData,
} from "@/lib/data/types";
import type { Plan } from "@/lib/plans";
import { AddRowSheet } from "./add-row-sheet";
import { ActionPreviewDialog } from "./action-preview-dialog";
import {
  ApiError,
  applyAction,
  errorMessage,
  exportUrl,
  fetchRows,
  getDatasetSummary,
  insertRow,
  previewAction,
  removeRow,
  runHealthCheck,
  undoChange,
  updateDataset,
  updateRow,
} from "./api";
import { datasetPath } from "@/lib/data/slug";
import { ColumnDialog, NEW_COLUMN, type ColumnDialogState } from "./column-dialog";
import { DataTable } from "./data-table";
import { EditableName } from "./editable-name";
import { notifyDatasetChanged, onDatasetChanged, openCopilot } from "./events";
import { FilterChips, FilterSheet } from "./filter-sheet";
import { uniqueColumnKey } from "@/lib/data/blank";
import { pluralize } from "./format";
import { HealthSheet } from "./health-sheet";
import { HistorySheet } from "./history-sheet";
import { usePublishPageTitle } from "@/components/dashboard/page-title";
import { setCurrentDataset } from "./current-dataset";
import { useDatasetRows, type InitialRows } from "./use-dataset-rows";

type Flagged = { label: string; rows: DataRow[]; missing: number };

export function DatasetManager({
  dataset: initial,
  plan,
  initialRows,
}: {
  dataset: DatasetSummary;
  plan: Plan;
  /** The first page of rows, read on the server so the table is filled on first paint. */
  initialRows?: InitialRows;
}) {
  const id = initial.id;
  const [dataset, setDataset] = useState(initial);
  const table = useDatasetRows(id, dataset.columns, initialRows);
  const { openFor, element: upgradeElement } = useUpgradePrompt();
  const returnTo = datasetPath(dataset.slug);

  // Tell the floating assistant which table is open (it lives outside this page).
  useEffect(() => {
    setCurrentDataset(id);
    return () => setCurrentDataset(null);
  }, [id]);
  // The top bar's breadcrumb and the sidebar's recent list follow the name (including renames).
  usePublishPageTitle(dataset.slug, dataset.name);

  const [addOpen, setAddOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [columnDialog, setColumnDialog] = useState<ColumnDialogState>(null);
  const [historyToken, setHistoryToken] = useState(0);
  const [flagged, setFlagged] = useState<Flagged | null>(null);
  const [flaggedLoading, setFlaggedLoading] = useState(false);

  const [report, setReport] = useState<HealthReport | null>(null);
  const [healthRunning, setHealthRunning] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [fixedIds, setFixedIds] = useState<ReadonlySet<string>>(new Set());
  const [busyIssueId, setBusyIssueId] = useState<string | null>(null);
  const [pending, setPending] = useState<{ preview: ActionPreview; issueId: string | null } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const ownWrite = useRef(false);
  const { reload, updateRowLocal, replaceRowLocal, removeRowLocal, appendRowLocal } = table;

  const showLimit = useCallback(
    (failure: unknown): boolean => {
      if (failure instanceof ApiError && failure.status === 402 && failure.limit) {
        openFor(failure.limit, returnTo);
        return true;
      }
      return false;
    },
    [openFor, returnTo],
  );

  // Refetch whenever the data changes anywhere (this screen, the assistant, undo).
  useEffect(() => {
    return onDatasetChanged(id, (scope) => {
      setHistoryToken((n) => n + 1);
      setStale(true);
      if (ownWrite.current) ownWrite.current = false;
      else setFlagged(null);
      // Editing a cell already updated the visible row from the server's reply, and the columns and
      // row count are unchanged: nothing to refetch.
      if (scope === "cells") return;
      reload();
      getDatasetSummary(id)
        .then(setDataset)
        .catch(() => undefined);
    });
  }, [id, reload]);

  function afterOwnWrite(scope?: "cells") {
    ownWrite.current = true;
    notifyDatasetChanged(id, scope);
  }

  async function undo(changeId: string) {
    try {
      await undoChange(id, changeId);
      toast.success("Change undone");
      notifyDatasetChanged(id);
    } catch (failure) {
      if (!showLimit(failure)) toast.error(errorMessage(failure));
    }
  }

  function toastWithUndo(message: string, changeId: string) {
    toast.success(message, { action: { label: "Undo", onClick: () => void undo(changeId) }, duration: 10_000 });
  }

  function patchFlagged(rowId: string, data: RowData | null) {
    setFlagged((current) =>
      current
        ? {
            ...current,
            rows:
              data === null
                ? current.rows.filter((r) => r.id !== rowId)
                : current.rows.map((r) => (r.id === rowId ? { ...r, data: { ...r.data, ...data } } : r)),
          }
        : current,
    );
  }

  async function commitCell(row: DataRow, column: Column, value: CellValue) {
    const previous = row.data[column.key] ?? null;
    updateRowLocal(row.id, { [column.key]: value });
    patchFlagged(row.id, { [column.key]: value });
    try {
      const result = await updateRow(id, row.id, { [column.key]: value });
      replaceRowLocal(result.row);
      toastWithUndo(`Updated ${column.label}`, result.changeId);
      afterOwnWrite("cells");
    } catch (failure) {
      updateRowLocal(row.id, { [column.key]: previous });
      patchFlagged(row.id, { [column.key]: previous });
      if (!showLimit(failure)) toast.error(errorMessage(failure));
    }
  }

  async function deleteRow(row: DataRow) {
    removeRowLocal(row.id);
    patchFlagged(row.id, null);
    try {
      const result = await removeRow(id, row.id);
      toastWithUndo("Row deleted", result.changeId);
      // The table already dropped the row; only the count in the header needs to follow.
      setDataset((current) => ({ ...current, rowCount: Math.max(0, current.rowCount - 1) }));
      afterOwnWrite("cells");
    } catch (failure) {
      reload();
      toast.error(errorMessage(failure));
    }
  }

  async function addRow(data: RowData): Promise<string | null> {
    try {
      const result = await insertRow(id, data);
      toastWithUndo("Row added", result.changeId);
      if (!table.sort && !table.filtered && !table.hasMore) {
        // Everything is on screen and unsorted, so the new row simply goes at the end: no refetch.
        appendRowLocal(result.row);
        setDataset((current) => ({ ...current, rowCount: current.rowCount + 1 }));
        afterOwnWrite("cells");
      } else {
        afterOwnWrite();
      }
      return null;
    } catch (failure) {
      if (showLimit(failure)) return "You've reached the row limit for your plan.";
      return errorMessage(failure);
    }
  }

  /** Typing into the empty row at the bottom of the table adds a row with that one value. */
  async function addRowFromGrid(column: Column, value: CellValue) {
    const problem = await addRow({ [column.key]: value });
    if (problem) toast.error(problem);
  }

  async function saveColumn(column: Column, next: { label: string; type: ColumnType }): Promise<string | null> {
    if (column.key === NEW_COLUMN.key) {
      const added: Column = { key: uniqueColumnKey(next.label, dataset.columns.map((c) => c.key)), label: next.label, type: next.type };
      try {
        const updated = await updateDataset(id, { columns: [...dataset.columns, added] });
        setDataset(updated);
        toast.success(`Added the ${next.label} column`);
        afterOwnWrite();
        return null;
      } catch (failure) {
        return errorMessage(failure);
      }
    }
    const columns = dataset.columns.map((c) => (c.key === column.key ? { ...c, label: next.label, type: next.type } : c));
    try {
      const updated = await updateDataset(id, { columns });
      setDataset(updated);
      toast.success(next.type !== column.type ? `${next.label} is now a ${next.type} column` : "Column renamed");
      afterOwnWrite();
      return null;
    } catch (failure) {
      return errorMessage(failure);
    }
  }

  async function saveName(name: string): Promise<string | null> {
    try {
      const updated = await updateDataset(id, { name });
      setDataset((current) => ({ ...current, name: updated.name, slug: updated.slug, updatedAt: updated.updatedAt }));
      // The address follows the name; update it in place (no reload, no new history entry).
      if (updated.slug !== dataset.slug) window.history.replaceState(null, "", datasetPath(updated.slug));
      toast.success("Renamed");
      return null;
    } catch (failure) {
      return errorMessage(failure);
    }
  }

  async function runHealth() {
    setHealthRunning(true);
    setHealthError(null);
    try {
      const result = await runHealthCheck(id);
      setReport(result);
      setFixedIds(new Set());
      setStale(false);
    } catch (failure) {
      if (!showLimit(failure)) setHealthError(errorMessage(failure));
    } finally {
      setHealthRunning(false);
    }
  }

  async function previewPlan(plan: ActionPlan, issueId: string | null) {
    if (issueId) setBusyIssueId(issueId);
    try {
      const preview = await previewAction(id, plan);
      setPending({ preview, issueId });
      setPreviewOpen(true);
    } catch (failure) {
      if (!showLimit(failure)) toast.error(errorMessage(failure));
    } finally {
      setBusyIssueId(null);
    }
  }

  async function confirmPending() {
    if (!pending) return;
    setConfirming(true);
    try {
      const result = await applyAction(id, pending.preview.plan);
      const issueId = pending.issueId;
      if (issueId) setFixedIds((current) => new Set(current).add(issueId));
      toastWithUndo(pending.preview.summary || "Change applied", result.changeId);
      setPreviewOpen(false);
      afterOwnWrite();
    } catch (failure) {
      if (!showLimit(failure)) toast.error(errorMessage(failure));
    } finally {
      setConfirming(false);
    }
  }

  async function showIssueRows(issue: HealthIssue) {
    setHealthOpen(false);
    setFlaggedLoading(true);
    const wanted = new Set(issue.rowIds);
    const found: DataRow[] = [];
    try {
      let page = 1;
      while (found.length < wanted.size && page <= 40) {
        const result = await fetchRows(id, { search: "", sort: null, page, pageSize: 100, where: null });
        for (const row of result.rows) if (wanted.has(row.id)) found.push(row);
        if (page * (result.pageSize || 100) >= result.total) break;
        page += 1;
      }
      setFlagged({ label: issue.message, rows: found, missing: wanted.size - found.length });
    } catch (failure) {
      toast.error(errorMessage(failure));
    } finally {
      setFlaggedLoading(false);
    }
  }

  const columns = dataset.columns;
  const flaggedIds = flagged ? new Set(flagged.rows.map((r) => r.id)) : undefined;
  const shownRows = flagged ? flagged.rows : table.rows;
  const noRowsAtAll = !table.initialLoading && !table.filtered && table.total === 0 && !flagged;
  const noMatches = !flagged && !table.initialLoading && table.total === 0 && table.filtered && !table.error;

  function askAboutRow(row: DataRow) {
    const first = columns[0];
    const value = first ? row.data[first.key] : null;
    openCopilot(first && value !== null && value !== undefined ? `Tell me about the row where ${first.label} is "${String(value)}"` : undefined);
  }

  function askAboutColumn(column: Column) {
    openCopilot(`What is the "${column.label}" column for, and what does it contain? Explain it in easy words.`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 border-b border-border pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-1">
          <Link
            href="/dashboard/data"
            className="inline-flex min-h-9 items-center gap-1 rounded text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            My data
          </Link>
          <EditableName key={dataset.name} name={dataset.name} onSave={saveName} />
          <p className="text-sm text-muted-foreground tabular-nums">
            {pluralize(dataset.rowCount, "row")} × {pluralize(columns.length, "column")}
            {dataset.sourceFilename ? ` · from ${dataset.sourceFilename}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => openCopilot()} className="h-11 gap-1.5 sm:h-9">
            <MessageSquare aria-hidden="true" />
            Ask AI
          </Button>
          <Button variant="outline" onClick={() => setHealthOpen(true)} className="h-11 gap-1.5 sm:h-9">
            <Stethoscope aria-hidden="true" />
            Health check
          </Button>
          <Button variant="outline" onClick={() => setHistoryOpen(true)} className="h-11 gap-1.5 sm:h-9">
            <History aria-hidden="true" />
            History
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="h-11 gap-1.5 sm:h-9" />}>
              <Download aria-hidden="true" />
              Export
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem className="min-h-9" render={<a href={exportUrl(id, "xlsx")} download />}>
                Excel (.xlsx)
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-9" render={<a href={exportUrl(id, "csv")} download />}>
                CSV (.csv)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={table.searchInput}
            onChange={(event) => table.setSearchInput(event.target.value)}
            placeholder="Search every column…"
            aria-label="Search all columns"
            disabled={flagged !== null}
            className="h-11 pl-9 sm:h-9"
          />
        </div>
        <FilterSheet
          columns={columns}
          chips={table.chips}
          match={table.match}
          onAdd={table.addChip}
          onRemove={table.removeChip}
          onMatch={table.setMatch}
          onClear={table.clearFilters}
        />
        <Button variant="outline" onClick={() => setAddOpen(true)} className="h-11 gap-1.5 sm:h-9">
          <Plus aria-hidden="true" />
          Add row
        </Button>
      </div>

      <FilterChips columns={columns} chips={table.chips} match={table.match} onRemove={table.removeChip} onClear={table.clearFilters} />

      {flagged || flaggedLoading ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm text-foreground">
          {flaggedLoading ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              Finding those rows…
            </span>
          ) : flagged ? (
            <>
              <span>
                Showing {pluralize(flagged.rows.length, "flagged row")}: {flagged.label}
                {flagged.missing > 0 ? ` (${pluralize(flagged.missing, "more row")} not shown)` : ""}
              </span>
              <Button variant="outline" size="sm" onClick={() => setFlagged(null)} className="h-11 gap-1 sm:h-8">
                <X aria-hidden="true" />
                Show all rows
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {table.error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <span className="inline-flex items-center gap-2">
            <AlertCircle aria-hidden="true" className="size-4" />
            {table.error}
          </span>
          <Button variant="outline" size="sm" onClick={table.reload} className="h-11 sm:h-8">
            Try again
          </Button>
        </div>
      ) : null}

      {noRowsAtAll ? (
        <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
          This sheet is empty. Click the first empty row below and start typing, or ask the assistant to add some rows for you.
        </p>
      ) : null}

      {noMatches ? (
        <EmptyState
          icon={<SearchX aria-hidden="true" className="size-5" />}
          title="No rows match"
          body="Try a different search or loosen your filters."
          action={
            <Button variant="outline" onClick={table.clearFilters} className="h-11 sm:h-9">
              Clear filters
            </Button>
          }
        />
      ) : (
        <DataTable
          columns={columns}
          rows={shownRows}
          sort={table.sort}
          onSort={table.toggleSort}
          initialLoading={!flagged && table.initialLoading}
          dim={!flagged && table.loading && !table.initialLoading}
          highlightIds={flaggedIds}
          onCommitCell={(row, column, value) => void commitCell(row, column, value)}
          onDeleteRow={(row) => void deleteRow(row)}
          onAskAboutRow={askAboutRow}
          onAskAboutColumn={askAboutColumn}
          hasMore={!flagged && table.hasMore}
          loadingMore={table.loadingMore}
          onReachEnd={table.loadMore}
          onRenameColumn={(column) => setColumnDialog({ column, mode: "rename" })}
          onChangeColumnType={(column) => setColumnDialog({ column, mode: "type" })}
          onAddColumn={() => setColumnDialog({ column: NEW_COLUMN, mode: "add" })}
          canAddRow={!flagged && !table.filtered && !table.hasMore && !table.error}
          onAddRow={(column, value) => void addRowFromGrid(column, value)}
        />
      )}

      {!flagged && !noRowsAtAll && !noMatches ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums" aria-live="polite">
          <p>
            {table.initialLoading
              ? "Loading rows…"
              : table.hasMore
                ? `Showing ${table.rows.length.toLocaleString("en-US")} of ${pluralize(table.total, "row")}. Scroll for more.`
                : pluralize(table.total, "row")}
          </p>
          {table.loadMoreError ? (
            <p className="flex items-center gap-2 text-destructive">
              {table.loadMoreError}
              <Button variant="outline" size="sm" onClick={table.loadMore} className="h-9">
                Try again
              </Button>
            </p>
          ) : null}
        </div>
      ) : null}

      <AddRowSheet open={addOpen} onOpenChange={setAddOpen} columns={columns} onSubmit={addRow} />
      <ColumnDialog state={columnDialog} onOpenChange={(open) => (open ? undefined : setColumnDialog(null))} onSave={saveColumn} />
      <HistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        datasetId={id}
        plan={plan}
        refreshToken={historyToken}
        onUpgrade={(reason) => openFor(reason, returnTo)}
      />
      <HealthSheet
        plan={plan}
        datasetId={id}
        onUpgrade={() => openFor("pro_feature", returnTo, "fix_all")}
        onFixedMany={(issueIds) => {
          setFixedIds((current) => new Set([...current, ...issueIds]));
          afterOwnWrite();
        }}
        open={healthOpen}
        onOpenChange={setHealthOpen}
        report={report}
        running={healthRunning}
        error={healthError}
        stale={stale && report !== null}
        fixedIds={fixedIds}
        busyIssueId={busyIssueId}
        onRun={() => void runHealth()}
        onShowRows={(issue) => void showIssueRows(issue)}
        onFix={(issue) => {
          if (issue.fix) void previewPlan(issue.fix, issue.id);
        }}
      />
      <ActionPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        preview={pending?.preview ?? null}
        columns={columns}
        onConfirm={confirmPending}
        confirming={confirming}
      />
      {upgradeElement}
    </div>
  );
}

function EmptyState({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-14 text-center">
      <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">{icon}</span>
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}
