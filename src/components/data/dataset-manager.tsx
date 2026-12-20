"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  Columns3,
  Download,
  FilePlus2,
  FileText,
  Grid3x3,
  Keyboard,
  History,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  BellRing,
  MoreHorizontal,
  Share2,
  Plus,
  Rows3,
  Search,
  SearchX,
  Stethoscope,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { overlayIsOpen, SHORTCUT_KEYS, useSheetShortcuts } from "./sheet-shortcuts";
import { EMPTY_DRAFTS, draftCellKeys, draftCount, dropColumn, dropRows, redoDraft, stageDraft, stageDrafts, undoDraft, type DraftState } from "./draft-edits";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { UnsavedBar } from "./unsaved-bar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { useUpgradePrompt } from "@/components/paywall/use-upgrade-prompt";
import type {
  ActionPlan,
  ActionPreview,
  CellValue,
  Column,
  DataRow,
  DatasetSummary,
  HealthIssue,
  HealthReport,
  RowData,
  WorkbookTab,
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
import { SheetTips } from "./sheet-tips";
import { DeleteColumnDialog } from "./delete-column-dialog";
import { carriedFullscreen, clearCarriedFullscreen } from "./fullscreen-carry";
import { WorkbookTabs } from "./workbook-tabs";
import { ChartsSheet } from "./charts-sheet";
import { AlertsBanner, AlertsSheet } from "./alerts-sheet";
import { PinnedCharts } from "./pinned-charts";
import { ShareDialog } from "./share-dialog";
import { ColumnDialog, NEW_COLUMN, type ColumnDialogState, type ColumnSave } from "./column-dialog";
import { DataTable } from "./data-table";
import { EditableName } from "./editable-name";
import { notifyDatasetChanged, onDatasetChanged, openCopilot, requestAddTab } from "./events";
import { FilterChips, FilterSheet } from "./filter-sheet";
import { uniqueColumnKey } from "@/lib/data/blank";
import { pluralize } from "./format";
import { HealthSheet } from "./health-sheet";
import { HistorySheet } from "./history-sheet";
import { usePublishPageTitle } from "@/components/dashboard/page-title";
import { setCurrentDataset } from "./current-dataset";
import { useDatasetRows, type InitialRows } from "./use-dataset-rows";
import { useColumnWidths, useGridlines } from "./use-sheet-view";

type Flagged = { label: string; rows: DataRow[]; missing: number };

export function DatasetManager({
  dataset: initial,
  plan,
  initialRows,
  tabs = [],
}: {
  dataset: DatasetSummary;
  plan: Plan;
  /** The other sheets of the workbook this one was imported with (empty for an ordinary spreadsheet). */
  tabs?: WorkbookTab[];
  /** The first page of rows, read on the server so the table is filled on first paint. */
  initialRows?: InitialRows;
}) {
  const id = initial.id;
  const [dataset, setDataset] = useState(initial);
  const table = useDatasetRows(id, dataset.columns, initialRows);
  const [columnToDelete, setColumnToDelete] = useState<Column | null>(null);
  // Arriving from another tab of the workbook while in full screen: stay in full screen.
  const [fullscreen, setFullscreen] = useState(carriedFullscreen);
  useEffect(() => {
    clearCarriedFullscreen();
  }, []);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // Typed-but-unsaved cell edits (see draft-edits.ts). `draftsRef` always holds the latest, for key handlers.
  const [draftState, setDraftState] = useState<DraftState>(EMPTY_DRAFTS);
  const draftsRef = useRef(draftState);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const lastSaved = useRef<string[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);

  // Full screen: stop the page behind from scrolling, and let Esc leave it (unless Esc is closing a dialog or cancelling a cell edit).
  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.dataset.sheetFullscreen = "";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (overlayIsOpen()) return;
      setFullscreen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      delete document.documentElement.dataset.sheetFullscreen;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [fullscreen]);
  const [gridlines, toggleGridlines] = useGridlines();
  const columnWidths = useColumnWidths(id);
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
  const [chartsOpen, setChartsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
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
  const { reload, replaceRowLocal, removeRowLocal, appendRowLocal } = table;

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

  function changeDrafts(update: (state: DraftState) => DraftState) {
    const next = update(draftsRef.current);
    draftsRef.current = next;
    setDraftState(next);
  }

  /** A typed edit waits as a draft until the reader saves it (button or Ctrl+S). */
  function stageCell(row: DataRow, column: Column, value: CellValue) {
    const saved = (flagged ? flagged.rows : table.rows).find((r) => r.id === row.id)?.data[column.key] ?? null;
    changeDrafts((state) => stageDraft(state, row.id, column.key, saved, value));
  }

  /** Several cells at once (a paste, a cleared block): one undo step. */
  function applyCells(edits: { row: DataRow; column: Column; value: CellValue }[]) {
    const source = new Map((flagged ? flagged.rows : table.rows).map((r) => [r.id, r]));
    changeDrafts((state) =>
      stageDrafts(
        state,
        edits.map((e) => ({ rowId: e.row.id, colKey: e.column.key, saved: source.get(e.row.id)?.data[e.column.key] ?? null, value: e.value })),
      ),
    );
  }

  async function undoMany(changeIds: string[]) {
    try {
      for (const changeId of [...changeIds].reverse()) await undoChange(id, changeId);
      toast.success(changeIds.length > 1 ? "Changes undone" : "Change undone");
      notifyDatasetChanged(id);
    } catch (failure) {
      if (!showLimit(failure)) toast.error(errorMessage(failure));
    }
  }

  async function saveDrafts() {
    if (savingRef.current) return;
    const entries = Object.entries(draftsRef.current.drafts);
    if (entries.length === 0) return;
    savingRef.current = true;
    setSaving(true);
    const savedIds: string[] = [];
    const changeIds: string[] = [];
    let cells = 0;
    let failure: unknown = null;
    try {
      // A few rows at a time, so a big batch of edits doesn't open dozens of requests at once.
      for (let i = 0; i < entries.length; i += 6) {
        const batch = entries.slice(i, i + 6);
        const results = await Promise.allSettled(batch.map(([rowId, data]) => updateRow(id, rowId, data)));
        results.forEach((result, n) => {
          const [rowId, data] = batch[n];
          if (result.status === "fulfilled") {
            replaceRowLocal(result.value.row);
            patchFlagged(rowId, result.value.row.data);
            savedIds.push(rowId);
            changeIds.push(result.value.changeId);
            cells += Object.keys(data).length;
          } else failure ??= result.reason;
        });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    changeDrafts((state) => dropRows(state, savedIds));
    if (changeIds.length > 0) {
      lastSaved.current = changeIds;
      toast.success(cells === 1 ? "Saved 1 change" : `Saved ${cells.toLocaleString("en-US")} changes`, {
        action: { label: "Undo", onClick: () => void undoMany(changeIds) },
        duration: 10_000,
      });
      afterOwnWrite("cells");
    }
    if (failure && !showLimit(failure)) toast.error(`${errorMessage(failure)} The rest of your edits are still waiting. Try saving again.`);
  }

  function discardDrafts() {
    changeDrafts(() => EMPTY_DRAFTS);
  }

  // Ctrl+S saves, Ctrl+Z takes back the latest edit (or, with nothing waiting, the latest save).
  // Typing in a box keeps the browser's own undo; leaving a cell first lets its edit count.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "s" && !event.shiftKey) {
        event.preventDefault(); // never the browser's "Save page"
        const active = document.activeElement;
        if (active instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) {
          active.blur(); // commits the cell being typed in
          window.setTimeout(() => void saveDrafts(), 60);
        } else void saveDrafts();
        return;
      }
      // Ctrl+Y or Ctrl+Shift+Z brings back an edit that was undone.
      if ((key === "y" && !event.shiftKey) || (key === "z" && event.shiftKey)) {
        const target = event.target instanceof HTMLElement ? event.target : null;
        if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
        if (overlayIsOpen()) return;
        if (draftsRef.current.redo.length > 0) {
          event.preventDefault();
          changeDrafts(redoDraft);
        }
        return;
      }
      if (key === "z" && !event.shiftKey) {
        const target = event.target instanceof HTMLElement ? event.target : null;
        if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
        if (overlayIsOpen()) return;
        if (draftCount(draftsRef.current) > 0) {
          event.preventDefault();
          changeDrafts(undoDraft);
        } else if (lastSaved.current.length > 0) {
          event.preventDefault();
          const ids = lastSaved.current;
          lastSaved.current = [];
          void undoMany(ids);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Unsaved edits: warn before the tab closes or the reader follows a link away.
  const unsaved = draftCount(draftState);
  useEffect(() => {
    if (unsaved === 0) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.hasAttribute("download") || link.getAttribute("target") === "_blank") return;
      const href = link.getAttribute("href") ?? "";
      if (!href.startsWith("/") || href.startsWith("//")) return;
      if (!window.confirm("You have changes that are not saved yet. Leave without saving them?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved]);

  async function deleteRow(row: DataRow) {
    changeDrafts((state) => dropRows(state, [row.id]));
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

  /** Rows pasted below the last one are added in one step, so a single Undo takes them all back. */
  async function addRowsFromPaste(rows: RowData[]) {
    try {
      const result = await applyAction(id, { kind: "insert", rows });
      toastWithUndo(`${pluralize(rows.length, "row")} added`, result.changeId);
      afterOwnWrite();
    } catch (failure) {
      if (showLimit(failure)) toast.error("You've reached the row limit for your plan, so the new rows weren't added.");
      else toast.error(`${errorMessage(failure)} The new rows weren't added.`);
    }
  }

  /** Typing into the empty row at the bottom of the table adds a row with that one value. */
  async function addRowFromGrid(column: Column, value: CellValue) {
    const problem = await addRow({ [column.key]: value });
    if (problem) toast.error(problem);
  }

  async function saveColumn(column: Column, next: ColumnSave): Promise<string | null> {
    if (column.key === NEW_COLUMN.key) {
      const added: Column = { key: uniqueColumnKey(next.label, dataset.columns.map((c) => c.key)), label: next.label, type: next.type };
      // From the right-click menu the column goes beside the one that was clicked; otherwise at the end.
      const at = Math.max(0, Math.min(next.at ?? columnDialog?.at ?? dataset.columns.length, dataset.columns.length));
      try {
        const updated = await updateDataset(id, { columns: [...dataset.columns.slice(0, at), added, ...dataset.columns.slice(at)] });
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

  async function deleteColumn(column: Column) {
    const before = dataset.columns;
    const remaining = before.filter((c) => c.key !== column.key);
    try {
      const updated = await updateDataset(id, { columns: remaining });
      setDataset(updated);
      changeDrafts((state) => dropColumn(state, column.key));
      table.forgetColumn(column.key);
      afterOwnWrite();
      toast.success(`Deleted the ${column.label} column`, {
        duration: 10_000,
        action: {
          label: "Undo",
          onClick: () => {
            updateDataset(id, { columns: before })
              .then((restored) => {
                setDataset(restored);
                afterOwnWrite();
                toast.success(`Brought back the ${column.label} column`);
              })
              .catch((failure: unknown) => toast.error(errorMessage(failure)));
          },
        },
      });
    } catch (failure) {
      toast.error(errorMessage(failure));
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
      const result = await applyAction(id, pending.preview.plan, pending.preview.fingerprint);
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
  const baseRows = flagged ? flagged.rows : table.rows;
  const draftRowIds = draftState.drafts;
  const shownRows = Object.keys(draftRowIds).length === 0 ? baseRows : baseRows.map((r) => (draftRowIds[r.id] ? { ...r, data: { ...r.data, ...draftRowIds[r.id] } } : r));
  const draftCells = draftCellKeys(draftState);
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

  useSheetShortcuts({
    search: () => searchRef.current?.focus(),
    fullscreen: () => setFullscreen((value) => !value),
    addRow: () => setAddOpen(true),
    addColumn: () => setColumnDialog({ column: NEW_COLUMN, mode: "add" }),
    askAi: () => openCopilot(),
    cellLines: toggleGridlines,
    help: () => setShortcutsOpen(true),
  });

  const searchBox = (
    <div className="relative min-w-0 flex-1 basis-full sm:basis-48">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={searchRef}
        type="search"
        value={table.searchInput}
        onChange={(event) => table.setSearchInput(event.target.value)}
        placeholder="Search every column…"
        aria-label="Search all columns"
        disabled={flagged !== null}
        className="h-11 pl-9 sm:h-9"
      />
      {table.searchInput === "" ? (
        <Kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 pointer-fine:inline-flex" aria-hidden="true">
          {SHORTCUT_KEYS.search}
        </Kbd>
      ) : null}
    </div>
  );

  const filterButton = (
    <FilterSheet
      columns={columns}
      chips={table.chips}
      match={table.match}
      onAdd={table.addChip}
      onRemove={table.removeChip}
      onMatch={table.setMatch}
      onClear={table.clearFilters}
    />
  );

  // One "Add" button instead of separate Row and Column buttons.
  const addMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="h-11 gap-1.5 sm:h-9" />}>
        <Plus aria-hidden="true" />
        Add
        <ChevronDown aria-hidden="true" className="size-3.5 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem className="min-h-11 items-start sm:min-h-9" onClick={() => setAddOpen(true)}>
          <Rows3 aria-hidden="true" className="mt-0.5" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span>Row</span>
            <span className="text-xs font-normal text-muted-foreground">A new line of data</span>
          </span>
          <DropdownMenuShortcut>{SHORTCUT_KEYS.addRow}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 items-start sm:min-h-9" onClick={() => setColumnDialog({ column: NEW_COLUMN, mode: "add" })}>
          <Columns3 aria-hidden="true" className="mt-0.5" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span>Column</span>
            <span className="text-xs font-normal text-muted-foreground">A new field for every row</span>
          </span>
          <DropdownMenuShortcut>{SHORTCUT_KEYS.addColumn}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 items-start sm:min-h-9" onClick={requestAddTab}>
          <FilePlus2 aria-hidden="true" className="mt-0.5" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span>Tab</span>
            <span className="text-xs font-normal text-muted-foreground">Another sheet in this workbook</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Everything used less often lives behind one "More" button, so only the everyday controls are on screen.
  const moreMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" aria-label="More actions" title="More actions" className="h-11 gap-1.5 max-sm:px-3 sm:h-9" />}
      >
        <MoreHorizontal aria-hidden="true" />
        <span className="max-sm:sr-only">More</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem className={cn("min-h-11 sm:min-h-9", !fullscreen && "sm:hidden")} onClick={() => setChartsOpen(true)}>
          <BarChart3 aria-hidden="true" />
          Charts
        </DropdownMenuItem>
        <DropdownMenuItem className={cn("min-h-11 sm:min-h-9", !fullscreen && "sm:hidden")} onClick={() => setShareOpen(true)}>
          <Share2 aria-hidden="true" />
          Share link
        </DropdownMenuItem>
        <DropdownMenuItem className={cn("min-h-11 sm:min-h-9", !fullscreen && "sm:hidden")} onClick={() => setHealthOpen(true)}>
          <Stethoscope aria-hidden="true" />
          Health check
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 sm:min-h-9" onClick={() => setAlertsOpen(true)}>
          <BellRing aria-hidden="true" />
          Alerts
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 sm:min-h-9" onClick={() => setHistoryOpen(true)}>
          <History aria-hidden="true" />
          History and undo
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 sm:min-h-9" render={<a href={exportUrl(id, "xlsx")} download />}>
          <Download aria-hidden="true" />
          Export to Excel
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 sm:min-h-9" render={<a href={exportUrl(id, "csv")} download />}>
          <Download aria-hidden="true" />
          Export to CSV
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 sm:min-h-9" render={<a href={exportUrl(id, "pdf")} download />}>
          <FileText aria-hidden="true" />
          Export to PDF
        </DropdownMenuItem>
        {fullscreen ? (
          <DropdownMenuItem className="min-h-11 sm:min-h-9" onClick={toggleGridlines}>
            <Grid3x3 aria-hidden="true" />
            {gridlines ? "Hide cell lines" : "Show cell lines"}
            <DropdownMenuShortcut>{SHORTCUT_KEYS.cellLines}</DropdownMenuShortcut>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem className="max-sm:hidden sm:min-h-9" onClick={() => setShortcutsOpen(true)}>
          <Keyboard aria-hidden="true" />
          Keyboard shortcuts
          <DropdownMenuShortcut>{SHORTCUT_KEYS.help}</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        fullscreen && "fixed inset-0 z-40 gap-3 overflow-hidden bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150 sm:p-4",
      )}
    >
      {fullscreen ? (
        // Focus mode: one slim bar. Only the name, search, filters, Add and a More menu stay in view.
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border pb-3">
          <Button variant="default" onClick={() => setFullscreen(false)} title="Back to the normal view (Esc or F)" className="h-11 gap-1.5 sm:h-9">
            <Minimize2 aria-hidden="true" />
            Exit
          </Button>
          <div className="min-w-0 max-w-[14rem] shrink">
            <p className="truncate text-sm font-semibold text-foreground">{dataset.name}</p>
            <p className="truncate text-xs text-muted-foreground tabular-nums">
              {pluralize(dataset.rowCount, "row")} × {pluralize(columns.length, "column")}
            </p>
          </div>
          {searchBox}
          {filterButton}
          {addMenu}
          <Button
            variant="outline"
            onClick={() => openCopilot()}
            aria-label="Ask AI"
            title="Ask AI (A)"
            className="h-11 gap-1.5 border-primary/40 bg-primary/10 font-medium text-primary hover:bg-primary/20 hover:text-primary max-sm:px-3 sm:h-9 dark:bg-primary/15 dark:hover:bg-primary/25"
          >
            <MessageSquare aria-hidden="true" />
            <span className="max-sm:sr-only">Ask AI</span>
          </Button>
          {moreMenu}
        </div>
      ) : (
        <>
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
              <Button variant="outline" onClick={() => setChartsOpen(true)} className="hidden h-11 gap-1.5 sm:inline-flex sm:h-9">
                <BarChart3 aria-hidden="true" />
                Charts
              </Button>
              <Button variant="outline" onClick={() => setShareOpen(true)} className="hidden h-11 gap-1.5 sm:inline-flex sm:h-9">
                <Share2 aria-hidden="true" />
                Share
              </Button>
              <Button variant="outline" onClick={() => setHealthOpen(true)} className="hidden h-11 gap-1.5 sm:inline-flex sm:h-9">
                <Stethoscope aria-hidden="true" />
                Health check
              </Button>
              {moreMenu}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {searchBox}
            {filterButton}
            {addMenu}
            <Button
              variant="outline"
              onClick={toggleGridlines}
              aria-pressed={gridlines}
              aria-label="Cell lines"
              title={gridlines ? "Hide the lines between cells (G)" : "Show lines between cells (G)"}
              className="h-11 gap-1.5 max-sm:px-3 sm:h-9"
            >
              <Grid3x3 aria-hidden="true" />
              <span className="max-md:sr-only">Cell lines</span>
            </Button>
            <Button
              variant="outline"
              onClick={() => setFullscreen(true)}
              title="Make the sheet fill the whole window (F)"
              className="h-11 gap-1.5 max-sm:px-3 sm:h-9"
            >
              <Maximize2 aria-hidden="true" />
              <span className="max-md:sr-only">Full screen</span>
            </Button>
          </div>

          <SheetTips />
        </>
      )}

      <WorkbookTabs tabs={tabs} current={{ id, slug: dataset.slug, name: dataset.name, rowCount: dataset.rowCount }} />

      {fullscreen ? null : <AlertsBanner datasetId={id} onOpen={() => setAlertsOpen(true)} />}
      {fullscreen ? null : <PinnedCharts datasetId={id} />}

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
          tall={fullscreen}
          gridlines={gridlines}
          widths={columnWidths.widths}
          onResizeColumn={columnWidths.setWidth}
          columns={columns}
          rows={shownRows}
          sort={table.sort}
          onSort={table.toggleSort}
          initialLoading={!flagged && table.initialLoading}
          dim={!flagged && table.loading && !table.initialLoading}
          highlightIds={flaggedIds}
          onCommitCell={stageCell}
          onApplyCells={applyCells}
          onAddRows={(rows) => void addRowsFromPaste(rows)}
          draftCells={draftCells}
          onDeleteRow={(row) => void deleteRow(row)}
          onAskAboutRow={askAboutRow}
          onAskAboutColumn={askAboutColumn}
          hasMore={!flagged && table.hasMore}
          loadingMore={table.loadingMore}
          onReachEnd={table.loadMore}
          onRenameColumn={(column) => setColumnDialog({ column, mode: "rename" })}
          onChangeColumnType={(column) => setColumnDialog({ column, mode: "type" })}
          onDeleteColumn={setColumnToDelete}
          onAddColumn={() => setColumnDialog({ column: NEW_COLUMN, mode: "add" })}
          onInsertColumn={(at) => setColumnDialog({ column: NEW_COLUMN, mode: "add", at })}
          canAddRow={!flagged && !table.filtered && !table.hasMore && !table.error}
          onAddRow={(column, value) => void addRowFromGrid(column, value)}
        />
      )}

      {!flagged && !noRowsAtAll && !noMatches ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums" aria-live="polite">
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
              <Button variant="outline" size="sm" onClick={table.retryLoadMore} className="h-9">
                Try again
              </Button>
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="ml-auto hidden items-center gap-1.5 rounded text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 pointer-fine:inline-flex"
          >
            <Keyboard aria-hidden="true" className="size-3.5" />
            {fullscreen ? (
              <>
                <Kbd>Esc</Kbd> to exit ·{" "}
              </>
            ) : null}
            <Kbd>{SHORTCUT_KEYS.help}</Kbd> for shortcuts
          </button>
        </div>
      ) : null}

      <UnsavedBar count={unsaved} saving={saving} onSave={() => void saveDrafts()} onDiscard={discardDrafts} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <AddRowSheet open={addOpen} onOpenChange={setAddOpen} columns={columns} onSubmit={addRow} />
      <DeleteColumnDialog
        column={columnToDelete}
        isLast={columns.length <= 1}
        onOpenChange={(open) => (open ? undefined : setColumnToDelete(null))}
        onConfirm={deleteColumn}
      />
      <ColumnDialog state={columnDialog} columns={dataset.columns} onOpenChange={(open) => (open ? undefined : setColumnDialog(null))} onSave={saveColumn} />
      <HistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        datasetId={id}
        plan={plan}
        refreshToken={historyToken}
        onUpgrade={(reason) => openFor(reason, returnTo)}
      />
      <ChartsSheet datasetId={id} open={chartsOpen} onOpenChange={setChartsOpen} />
      <ShareDialog datasetId={id} open={shareOpen} onOpenChange={setShareOpen} />
      <AlertsSheet datasetId={id} columns={columns} open={alertsOpen} onOpenChange={setAlertsOpen} />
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
