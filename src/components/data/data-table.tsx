"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  ClipboardPaste,
  Copy,
  Eraser,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import type { CellValue, Column, DataRow, RowData } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { CellEditor, type CellMove } from "./cell-editor";
import { clampRange, inRange, isSingleCell, makeRange, rangeCellCount } from "./cell-range";
import { parseClipboardText, toClipboardText } from "./clipboard";
import { planFillDown } from "./fill-plan";
import { planPaste, rangeToGrid } from "./paste-plan";
import { summarizeRange } from "./range-summary";
import { COLUMN_TYPE_ICONS } from "./column-icons";
import { cellHref, COLUMN_TYPE_LABELS, formatCell, isNumericType } from "./format";
import type { SortState } from "./use-dataset-rows";
import { autoColumnWidths } from "./column-widths";
import { clampWidth } from "./use-sheet-view";

const SUMMARY_NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

type Props = {
  /** Full-screen mode: the scroll box uses nearly the whole window height. */
  tall?: boolean;
  columns: Column[];
  rows: DataRow[];
  sort: SortState;
  onSort: (key: string) => void;
  initialLoading: boolean;
  /** Dim the rows while a new query loads. */
  dim: boolean;
  highlightIds?: ReadonlySet<string>;
  /** Cells with an edit that is not saved yet, as "rowId:columnKey". */
  draftCells?: ReadonlySet<string>;
  onCommitCell: (row: DataRow, column: Column, value: CellValue) => void;
  /** Several cells at once (a paste, a cleared range). The sheet records them as one undo step. */
  onApplyCells?: (edits: { row: DataRow; column: Column; value: CellValue }[]) => void;
  /** Rows pasted below the last one. */
  onAddRows?: (rows: RowData[]) => void;
  onDeleteRow: (row: DataRow) => void;
  onAskAboutRow: (row: DataRow) => void;
  onAskAboutColumn: (column: Column) => void;
  /** More rows exist on the server; the table asks for them as the reader nears the bottom. */
  hasMore?: boolean;
  loadingMore?: boolean;
  onReachEnd?: () => void;
  onRenameColumn: (column: Column) => void;
  onChangeColumnType: (column: Column) => void;
  onDeleteColumn: (column: Column) => void;
  /** Opens the "add a column" dialog (the "+" header and the empty cells beside the data). */
  onAddColumn: () => void;
  /** Add a column at this position (0 = first), from the right-click menu. */
  onInsertColumn?: (index: number) => void;
  /** Show an empty row after the last one; typing into it adds a row. Only when the whole sheet is loaded. */
  canAddRow?: boolean;
  onAddRow?: (column: Column, value: CellValue) => void;
  /** Lines between cells (on by default). */
  gridlines?: boolean;
  /** Saved widths by column key, and how to change one (`null` = automatic). */
  widths?: Readonly<Record<string, number>>;
  onResizeColumn?: (key: string, px: number | null) => void;
};

type CellRef = { row: number; col: number };

/** Stands in for a row id while the empty "new row" at the bottom is being typed into. */
const NEW_ROW = "__new__";

/** Smallest height the table is squeezed to on a short screen, and the room kept under it for the row count line. */
const FIT_MIN_HEIGHT = 416;
const FIT_MIN_HEIGHT_PHONE = 320;
const FIT_BOTTOM_SPACE = 72;
/** Below the large breakpoint a navigation bar sits at the bottom of the screen. */
const FIT_BOTTOM_SPACE_WITH_NAV = 150;

/** Width of the row-number column; the first data column sticks just to its right. */
const SERIAL_WIDTH = "3rem";
const serialStyle = { width: SERIAL_WIDTH, minWidth: SERIAL_WIDTH } as const;
/** Where the first data column sticks (see `sm:left-(--stick-left)`). On a phone it scrolls like the rest: pinned, it would take half the screen. */
const afterSerial = { "--stick-left": SERIAL_WIDTH } as React.CSSProperties;
/** Room for the "Ask AI" and "more" buttons at the end of each row. */
/** Pinned to the right edge so the row buttons stay in reach on wide sheets. */
const actionsStyle = { right: 0 } as const;

/** Inline style for a data cell: the pinned offset of the first column and a saved width, if any. */
function cellStyle(index: number, width: number | undefined): React.CSSProperties | undefined {
  if (index === 0 && width === undefined) return afterSerial;
  if (width === undefined) return undefined;
  return { ...(index === 0 ? afterSerial : {}), width, minWidth: width, maxWidth: width };
}

export function DataTable({
  tall = false,
  columns,
  rows,
  sort,
  onSort,
  initialLoading,
  dim,
  highlightIds,
  draftCells,
  onCommitCell,
  onApplyCells,
  onAddRows,
  onDeleteRow,
  onAskAboutRow,
  onAskAboutColumn,
  hasMore = false,
  loadingMore = false,
  onReachEnd,
  onRenameColumn,
  onChangeColumnType,
  onDeleteColumn,
  onAddColumn,
  onInsertColumn,
  canAddRow = false,
  onAddRow,
  gridlines = true,
  widths = {},
  onResizeColumn,
}: Props) {
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<CellRef>({ row: 0, col: 0 });
  // The other corner of the selected block. It follows the active cell unless Shift or a drag is extending the block.
  const [anchor, setAnchor] = useState<CellRef>({ row: 0, col: 0 });
  // Columns hidden past the right edge, and the height that lets the whole table (and its scrollbar) fit the screen.
  const [moreRight, setMoreRight] = useState<{ offset: number } | null>(null);
  const [fitHeight, setFitHeight] = useState<number | null>(null);
  // The right-click menu: whether it is open, and the cell it was opened on.
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuCell, setMenuCell] = useState<CellRef>({ row: 0, col: 0 });
  const keepAnchor = useRef(false);
  const dragging = useRef(false);
  // A finger tap edits straight away (there is no double-click on a phone); a mouse click only selects.
  const lastPointer = useRef<string>("mouse");
  const [editing, setEditing] = useState<{ rowId: string; colKey: string; seed?: string } | null>(null);
  // The rows can shrink (filters, deletes); keep one cell reachable with Tab.
  const showNewRow = canAddRow && !initialLoading && onAddRow !== undefined;
  const rowCount = rows.length + (showNewRow ? 1 : 0);
  const activeRow = Math.min(active.row, Math.max(0, rowCount - 1));
  const activeCol = Math.min(active.col, Math.max(0, columns.length - 1));
  // The block of cells that copy, cut, paste and Delete act on (just the active cell when nothing is dragged out).
  const range = clampRange(makeRange(anchor, { row: activeRow, col: activeCol }), Math.max(0, rowCount - 1), Math.max(0, columns.length - 1));
  const multi = !isSingleCell(range);
  // Like a desktop spreadsheet's status bar: the figures for a selected block of numbers.
  const selectionSummary = multi ? summarizeRange(range, rows, columns) : null;

  const focusCell = useCallback((row: number, col: number) => {
    const target = tableRef.current?.querySelector<HTMLElement>(`td[data-row="${row}"][data-col="${col}"]`);
    target?.focus();
  }, []);

  /** Move the cursor and stretch the selected block to it, keeping the anchor where it was. */
  const extendTo = useCallback(
    (row: number, col: number) => {
      keepAnchor.current = true;
      focusCell(row, col);
      keepAnchor.current = false;
    },
    [focusCell],
  );

  // A drag ends wherever the mouse is let go.
  useEffect(() => {
    const stop = () => {
      dragging.current = false;
    };
    window.addEventListener("mouseup", stop);
    return () => window.removeEventListener("mouseup", stop);
  }, []);

  const stopEditing = useCallback(
    (refocus: CellRef) => {
      setEditing(null);
      window.setTimeout(() => focusCell(refocus.row, refocus.col), 0);
    },
    [focusCell],
  );

  // Show that there is more to the right. The horizontal scrollbar sits at the bottom of the table, which can be
  // below the fold, so a fade and an arrow at the edge say "more columns" without scrolling the page first.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const update = () => {
      const more = box.scrollLeft + box.clientWidth < box.scrollWidth - 2;
      // The row buttons are pinned to the right edge (left of the vertical scrollbar, if there is one); the cue sits just left of them.
      const pinned = (box.querySelector<HTMLElement>("th.sheet-actions-col")?.getBoundingClientRect().width ?? 0) + (box.offsetWidth - box.clientWidth);
      setMoreRight((current) => (more ? (current?.offset === pinned ? current : { offset: pinned }) : null));
    };
    update();
    box.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(box);
    if (tableRef.current) observer.observe(tableRef.current);
    return () => {
      box.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);

  // Size the table to the space left on the screen, so its bottom edge, with the horizontal scrollbar, is in view
  // without scrolling the page. (Full screen mode already fills the window.)
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || tall) return;
    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const top = box.getBoundingClientRect().top + window.scrollY;
        // Leave room under the table for the row count line.
        const min = window.innerWidth < 640 ? FIT_MIN_HEIGHT_PHONE : FIT_MIN_HEIGHT;
        const space = window.innerWidth < 1024 ? FIT_BOTTOM_SPACE_WITH_NAV : FIT_BOTTOM_SPACE;
        setFitHeight(Math.max(min, Math.round(window.innerHeight - top - space)));
      });
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, [tall]);

  // Keep the sheet continuous: when the end of the loaded rows scrolls near view, ask for the next chunk.
  // The observer is rebuilt after every chunk, so a tall screen keeps loading until it is filled.
  useEffect(() => {
    const end = endRef.current;
    const root = scrollRef.current;
    if (!end || !root || !hasMore || loadingMore || !onReachEnd) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onReachEnd();
      },
      { root, rootMargin: "0px 0px 400px 0px" },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, onReachEnd, rows.length]);

  /** Where the cursor lands after an edit: Enter moves down a row, Tab one column right (wrapping to the next row). */
  function afterEdit(r: number, c: number, move?: CellMove): CellRef {
    if (move === "down") return { row: Math.min(r + 1, rowCount - 1), col: c };
    if (move === "right") {
      return c + 1 < columns.length ? { row: r, col: c + 1 } : { row: Math.min(r + 1, rowCount - 1), col: 0 };
    }
    return { row: r, col: c };
  }

  function onGridKeyDown(event: React.KeyboardEvent<HTMLTableSectionElement>) {
    const cell = event.target;
    if (editing || !(cell instanceof HTMLElement) || cell.tagName !== "TD" || cell.dataset.row === undefined) return;
    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    const lastRow = rowCount - 1;
    const lastCol = columns.length - 1;
    const shift = event.shiftKey;
    const jump = event.ctrlKey || event.metaKey;
    // Shift stretches the block from where the cursor is; a plain move picks one cell.
    const from = shift ? { row: activeRow, col: activeCol } : { row, col };
    const move = (r: number, c: number) => {
      event.preventDefault();
      const nr = Math.max(0, Math.min(lastRow, r));
      const nc = Math.max(0, Math.min(lastCol, c));
      if (shift) extendTo(nr, nc);
      else focusCell(nr, nc);
    };
    // Ctrl and Shift combinations that are not moves (copy, cut and paste come as their own events).
    if (jump && event.key.toLowerCase() === "a") {
      event.preventDefault();
      // The whole loaded table; the "type to add a row" line is not part of it.
      setAnchor({ row: 0, col: 0 });
      setActive({ row: Math.max(0, rows.length - 1), col: lastCol });
      return;
    }
    if (jump && !event.shiftKey && event.key.toLowerCase() === "d") {
      // Fill down, as in Google Sheets (and never the browser's "bookmark this page").
      event.preventDefault();
      fillDown();
      return;
    }
    if (jump && !["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    switch (event.key) {
      case "ArrowDown":
        if (from.row >= lastRow && hasMore) onReachEnd?.();
        return move(jump ? lastRow : from.row + 1, from.col);
      case "ArrowUp":
        return move(jump ? 0 : from.row - 1, from.col);
      case "ArrowRight":
        return move(from.row, jump ? lastCol : from.col + 1);
      case "ArrowLeft":
        return move(from.row, jump ? 0 : from.col - 1);
      case "Home":
        return move(jump ? 0 : from.row, 0);
      case "End":
        return move(jump ? lastRow : from.row, lastCol);
      case "Delete":
      case "Backspace": {
        // Delete or Backspace empties the selected cell, or every cell of the selected block (Undo is in the toast and History).
        event.preventDefault();
        clearRange();
        return;
      }
      case "Escape":
        // First Escape shrinks a block back to one cell; the next leaves the cell so the single-key shortcuts (F, N, /, …) work again.
        event.preventDefault();
        if (multi) {
          setAnchor({ row: activeRow, col: activeCol });
          return;
        }
        cell.blur();
        scrollRef.current?.focus();
        return;
      case "Enter":
      case "F2": {
        event.preventDefault();
        const target = rows[row];
        const column = columns[col];
        if (column && target) setEditing({ rowId: target.id, colKey: column.key });
        else if (column && showNewRow && row === rows.length) setEditing({ rowId: NEW_ROW, colKey: column.key });
        return;
      }
    }
  }

  /** Empty every cell of the selected block that holds something. One undo step. */
  function clearRange() {
    const edits: { row: DataRow; column: Column; value: CellValue }[] = [];
    for (let r = range.r1; r <= Math.min(range.r2, rows.length - 1); r += 1) {
      for (let c = range.c1; c <= range.c2; c += 1) {
        const column = columns[c];
        if (column && (rows[r].data[column.key] ?? null) !== null) edits.push({ row: rows[r], column, value: null });
      }
    }
    if (edits.length === 0) return;
    if (onApplyCells) onApplyCells(edits);
    else for (const edit of edits) onCommitCell(edit.row, edit.column, edit.value);
  }

  /** Text boxes inside the table (a cell being edited) keep the browser's own copy and paste. */
  function ownsClipboard(event: React.ClipboardEvent): boolean {
    if (editing) return false;
    const target = event.target;
    return target instanceof HTMLElement && target.tagName === "TD" && target.dataset.row !== undefined;
  }

  /** The text of the selected block for the clipboard, or null when nothing in it is a row of the table. */
  function selectedText(): string | null {
    const grid = rangeToGrid(range, rows, columns);
    return grid.length === 0 ? null : toClipboardText(grid);
  }

  /** Tell the person what was copied; a cut also empties the block. */
  function afterCopy(cut: boolean) {
    const cells = rangeCellCount({ ...range, r2: Math.min(range.r2, rows.length - 1) });
    if (cut) clearRange();
    toast(`${cut ? "Cut" : "Copied"} ${cells === 1 ? "1 cell" : `${cells.toLocaleString("en-US")} cells`}${cut ? " (press Ctrl+V to paste)" : ""}`, { duration: 1800 });
  }

  function onGridCopy(event: React.ClipboardEvent<HTMLTableSectionElement>, cut: boolean) {
    if (!ownsClipboard(event)) return;
    const text = selectedText();
    if (text === null) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", text);
    afterCopy(cut);
  }

  function onGridPaste(event: React.ClipboardEvent<HTMLTableSectionElement>) {
    if (!ownsClipboard(event)) return;
    const text = event.clipboardData.getData("text/plain");
    if (text === "") return;
    event.preventDefault();
    pasteText(text);
  }

  /** Copy or cut from the right-click menu. The browser may refuse to touch the clipboard outside a key press. */
  async function menuCopy(cut: boolean) {
    const text = selectedText();
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error(`Your browser didn't allow that. Click a cell and press Ctrl+${cut ? "X" : "C"} instead.`);
      return;
    }
    afterCopy(cut);
  }

  async function menuPaste() {
    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch {
      toast.error("Your browser didn't allow that. Click a cell and press Ctrl+V instead.");
      return;
    }
    if (text === "") {
      toast.info("The clipboard is empty.");
      return;
    }
    pasteText(text);
  }

  /** Fill down (Ctrl+D): copy the top row of the selection down, or the row above into a single cell. */
  function fillDown() {
    const fills = planFillDown(range, rows, columns);
    if (fills.length === 0) {
      toast.info(rows.length === 0 || (!multi && range.r1 === 0) ? "Select the cells to fill, from the cell to copy down to the last one." : "Nothing to change: those cells already match.");
      return;
    }
    const edits = fills.map((f) => ({ row: rows[f.rowIndex], column: f.column, value: f.value }));
    if (onApplyCells) onApplyCells(edits);
    else for (const edit of edits) onCommitCell(edit.row, edit.column, edit.value);
    toast.success(`Filled down ${fills.length === 1 ? "1 cell" : `${fills.length.toLocaleString("en-US")} cells`}. Press Ctrl+S to save, or Ctrl+Z to undo.`, { duration: 4000 });
  }

  /**
   * Right-click on a cell opens the menu for it. A click inside the selected block keeps the block; a click
   * outside it selects that cell first, as Google Sheets does. Anywhere else (headers, the row numbers, the
   * row buttons) the browser's own menu is left alone.
   */
  function onCellContextMenu(event: React.MouseEvent<HTMLDivElement> & { preventBaseUIHandler?: () => void }) {
    const target = event.target instanceof Element ? event.target.closest("td") : null;
    const r = target?.dataset.row === undefined ? NaN : Number(target.dataset.row);
    const c = target?.dataset.col === undefined ? NaN : Number(target.dataset.col);
    if (editing || initialLoading || !Number.isInteger(r) || !Number.isInteger(c) || r >= rows.length) {
      event.preventBaseUIHandler?.();
      return;
    }
    if (!inRange(range, r, c)) focusCell(r, c);
    setMenuCell({ row: r, col: c });
  }

  /** The items of the right-click menu: what the selected block can do, and what the cell's row and column can do. */
  function cellMenuItems() {
    const cells = rangeCellCount({ ...range, r2: Math.min(range.r2, rows.length - 1) });
    const column = columns[menuCell.col] ?? columns[activeCol];
    const row = rows[menuCell.row];
    const canFill = planFillDown(range, rows, columns).length > 0;
    const hasContent = rangeToGrid(range, rows, columns).some((line) => line.some((text) => text !== ""));
    const oneRow = range.r1 === range.r2;
    const item = "min-h-9";
    return (
      <>
        <DropdownMenuItem className={item} onClick={() => void menuCopy(true)}>
          <Scissors aria-hidden="true" />
          Cut
          <DropdownMenuShortcut>Ctrl+X</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem className={item} onClick={() => void menuCopy(false)}>
          <Copy aria-hidden="true" />
          Copy
          <DropdownMenuShortcut>Ctrl+C</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem className={item} onClick={() => void menuPaste()}>
          <ClipboardPaste aria-hidden="true" />
          Paste
          <DropdownMenuShortcut>Ctrl+V</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className={item} disabled={!canFill} onClick={fillDown}>
          <ArrowDownToLine aria-hidden="true" />
          Fill down
          <DropdownMenuShortcut>Ctrl+D</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem className={item} disabled={!hasContent} onClick={clearRange}>
          <Eraser aria-hidden="true" />
          {cells === 1 ? "Clear cell" : `Clear ${cells.toLocaleString("en-US")} cells`}
          <DropdownMenuShortcut>Del</DropdownMenuShortcut>
        </DropdownMenuItem>
        {onInsertColumn && column ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className={item} onClick={() => onInsertColumn(menuCell.col)}>
              <Plus aria-hidden="true" />
              Insert column to the left
            </DropdownMenuItem>
            <DropdownMenuItem className={item} onClick={() => onInsertColumn(menuCell.col + 1)}>
              <Plus aria-hidden="true" />
              Insert column to the right
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        {row ? (
          <DropdownMenuItem className={item} onClick={() => onAskAboutRow(row)}>
            <MessageSquare aria-hidden="true" />
            Ask AI about this row
          </DropdownMenuItem>
        ) : null}
        {column ? (
          <DropdownMenuItem className={item} onClick={() => onAskAboutColumn(column)}>
            <Sparkles aria-hidden="true" />
            Ask AI about the {column.label} column
          </DropdownMenuItem>
        ) : null}
        {oneRow && row ? (
          <DropdownMenuItem variant="destructive" className={item} onClick={() => onDeleteRow(row)}>
            <Trash2 aria-hidden="true" />
            Delete row {menuCell.row + 1}
          </DropdownMenuItem>
        ) : null}
      </>
    );
  }

  function pasteText(text: string) {
    const grid = parseClipboardText(text);
    const plan = planPaste({ grid, selection: range, rows, columns, canAddRows: showNewRow && onAddRows !== undefined });
    if (plan.cells === 0 && plan.skipped === 0) {
      toast.info(plan.clipped ? "Nothing was pasted: it falls outside the sheet." : "Nothing to paste.");
      return;
    }
    const edits = plan.edits.map((e) => ({ row: rows[e.rowIndex], column: e.column, value: e.value }));
    if (edits.length > 0) {
      if (onApplyCells) onApplyCells(edits);
      else for (const edit of edits) onCommitCell(edit.row, edit.column, edit.value);
    }
    if (plan.newRows.length > 0) onAddRows?.(plan.newRows);

    // Select what was pasted (as far as it is on screen).
    const width = Math.max(...grid.map((line) => line.length));
    const single = grid.length === 1 && width === 1;
    if (!(single && multi)) {
      const end = clampRange({ r1: 0, c1: 0, r2: range.r1 + grid.length - 1, c2: range.c1 + width - 1 }, Math.max(0, rowCount - 1), Math.max(0, columns.length - 1));
      setAnchor({ row: range.r1, col: range.c1 });
      setActive({ row: end.r2, col: end.c2 });
    }

    const notes: string[] = [];
    if (plan.skipped > 0) notes.push(`${plan.skipped.toLocaleString("en-US")} ${plan.skipped === 1 ? "value didn't" : "values didn't"} fit their column and ${plan.skipped === 1 ? "was" : "were"} skipped`);
    if (plan.clipped) notes.push("part of it fell outside the sheet");
    const done = `Pasted ${plan.cells.toLocaleString("en-US")} ${plan.cells === 1 ? "cell" : "cells"}`;
    const saveNote = edits.length > 0 ? " Press Ctrl+S to save, or Ctrl+Z to undo." : "";
    (notes.length > 0 ? toast.warning : toast.success)(`${done}.${notes.length > 0 ? ` ${notes.join("; ")}.` : ""}${saveNote}`, { duration: 6000 });
  }

  /** Typing on a focused cell starts an edit that replaces what was there. */
  function onGridKeyPress(event: React.KeyboardEvent<HTMLTableSectionElement>) {
    const cell = event.target;
    if (editing || !(cell instanceof HTMLElement) || cell.tagName !== "TD" || cell.dataset.row === undefined) return;
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    const row = Number(cell.dataset.row);
    const column = columns[Number(cell.dataset.col)];
    if (!column) return;
    const target = rows[row];
    if (target) setEditing({ rowId: target.id, colKey: column.key, seed: event.key });
    else if (showNewRow && row === rows.length) setEditing({ rowId: NEW_ROW, colKey: column.key, seed: event.key });
    event.preventDefault();
  }

  /** Selection by mouse, like Google Sheets: click selects, drag or Shift+click picks a block, double-click edits. */
  function cellEvents(r: number, c: number, isEditing: boolean, startEdit: () => void) {
    return {
      onFocus: () => {
        setActive({ row: r, col: c });
        if (!keepAnchor.current) setAnchor({ row: r, col: c });
      },
      onPointerDown: (event: React.PointerEvent) => {
        lastPointer.current = event.pointerType;
      },
      onMouseDown: (event: React.MouseEvent) => {
        if (isEditing || event.button !== 0) return;
        if (event.shiftKey) {
          event.preventDefault();
          extendTo(r, c);
          return;
        }
        setAnchor({ row: r, col: c });
        dragging.current = true;
      },
      onMouseEnter: () => {
        if (dragging.current && !isEditing) extendTo(r, c);
      },
      onClick: () => {
        if (!isEditing && lastPointer.current === "touch") startEdit();
      },
      onDoubleClick: () => {
        if (!isEditing) startEdit();
      },
    };
  }

  const lineR = gridlines ? "border-r" : "";
  // Starting widths follow the content. They are worked out once per set of columns (from the rows loaded at that
  // moment), so columns do not jump around as more rows scroll in or a cell is edited.
  const autoKey = `${rows.length > 0 ? "rows" : "empty"}|${columns.map((c) => `${c.key}:${c.label}:${c.type}`).join("|")}`;
  const [autoState, setAutoState] = useState(() => ({ key: autoKey, widths: autoColumnWidths(columns, rows) }));
  let auto = autoState.widths;
  if (autoState.key !== autoKey) {
    auto = autoColumnWidths(columns, rows);
    setAutoState({ key: autoKey, widths: auto });
  }
  const widthOf = (key: string): number | undefined => widths[key] ?? auto[key];

  return (
    <TooltipProvider delay={300}>
      <ContextMenu onOpenChange={setMenuOpen}>
      <div className={cn("relative flex flex-col", tall && "min-h-0")}>
      <ContextMenuTrigger ref={scrollRef} onContextMenu={onCellContextMenu} style={!tall && fitHeight !== null ? { maxHeight: fitHeight } : undefined} className={cn(
          "relative min-h-0 overflow-auto rounded-xl bg-card ring-1 ring-foreground/10",
          // Full screen: the page is a flex column, so the table takes whatever height is left and scrolls inside it.
          // Otherwise the height is measured (above); this is what shows before that.
          !tall && "max-h-[max(26rem,calc(100dvh-13rem))]",
        )} tabIndex={-1}>
        <table ref={tableRef} role="grid" aria-rowcount={rowCount + 1} className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                style={serialStyle}
                className={cn("sticky left-0 top-0 z-30 border-b border-border bg-muted px-2 text-center text-xs font-medium text-muted-foreground", lineR)}
              >
                <span aria-hidden="true">#</span>
                <span className="sr-only">Row number</span>
              </th>
              {columns.map((column, index) => (
                <HeaderCell
                  key={column.key}
                  column={column}
                  sticky={index === 0}
                  width={widthOf(column.key)}
                  customWidth={widths[column.key] !== undefined}
                  lines={gridlines}
                  onResize={onResizeColumn ? (px) => onResizeColumn(column.key, px) : undefined}
                  sort={sort}
                  onSort={onSort}
                  onAsk={() => onAskAboutColumn(column)}
                  onRename={() => onRenameColumn(column)}
                  onChangeType={() => onChangeColumnType(column)}
                  onDelete={() => onDeleteColumn(column)}
                />
              ))}
              <th scope="col" className="sticky top-0 z-10 min-w-28 border-b border-border bg-muted px-1 py-1">
                <button
                  type="button"
                  onClick={onAddColumn}
                  className="flex min-h-9 w-full items-center gap-1.5 rounded-md px-2 text-left text-xs font-medium text-muted-foreground outline-none hover:bg-background/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  Add column
                </button>
              </th>
              <th scope="col" style={actionsStyle} className="sheet-actions-col sticky top-0 z-20 border-b border-l border-border bg-muted px-2">
                <span className="sr-only">Row actions</span>
              </th>
            </tr>
          </thead>
          <tbody onKeyDown={(event) => { onGridKeyDown(event); if (!event.defaultPrevented) onGridKeyPress(event); }} onCopy={(event) => onGridCopy(event, false)} onCut={(event) => onGridCopy(event, true)} onPaste={onGridPaste} className={cn("transition-opacity", dim && "opacity-60")} aria-busy={dim || undefined}>
            {initialLoading
              ? Array.from({ length: 8 }, (_, r) => (
                  <tr key={r}>
                    <td style={serialStyle} className="sticky left-0 border-b border-border bg-card px-2" />
                    {columns.map((column, c) => (
                      <td
                        key={column.key}
                        style={c === 0 ? afterSerial : undefined}
                        className={cn("border-b border-border px-3 py-3", c === 0 && "bg-card sm:sticky sm:left-(--stick-left)")}
                      >
                        <Skeleton className="h-4 w-full max-w-40" />
                      </td>
                    ))}
                    <td className="border-b border-border" />
                    <td className="border-b border-border" />
                  </tr>
                ))
              : rows.map((row, r) => {
                  const highlighted = highlightIds?.has(row.id) ?? false;
                  return (
                    <tr key={row.id} aria-rowindex={r + 2} className="group/row">
                      <th
                        scope="row"
                        style={serialStyle}
                        className={cn(
                          "sticky left-0 z-[1] border-b border-border px-2 text-center text-xs font-normal tabular-nums text-muted-foreground",
                          lineR,
                          highlighted ? "bg-primary/10" : "bg-card group-hover/row:bg-muted",
                        )}
                      >
                        {r + 1}
                      </th>
                      {columns.map((column, c) => {
                        const isEditing = editing?.rowId === row.id && editing.colKey === column.key;
                        const value = row.data[column.key];
                        return (
                          <td
                            key={column.key}
                            style={cellStyle(c, widthOf(column.key))}
                            data-row={r}
                            data-col={c}
                            tabIndex={isEditing ? undefined : activeRow === r && activeCol === c ? 0 : -1}
                            {...cellEvents(r, c, isEditing, () => setEditing({ rowId: row.id, colKey: column.key }))}
                            aria-selected={multi && inRange(range, r, c) ? true : undefined}
                            aria-label={isEditing ? undefined : `${column.label}: ${formatCell(value, column.type, column.currency) || "empty"}${draftCells?.has(`${row.id}:${column.key}`) ? ", not saved yet" : ""}. Double-click or press Enter to edit.`}
                            className={cn(
                              "max-w-[22rem] cursor-cell border-b border-border px-3 align-middle outline-none",
                              !isEditing && "select-none",
                              lineR,
                              isEditing ? "py-[0.1875rem]" : "py-2.5",
                              "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                              c === 0 && "font-medium sm:sticky sm:left-(--stick-left) sm:z-[1]",
                              highlighted ? "bg-primary/10" : "bg-card group-hover/row:bg-muted",
                              draftCells?.has(`${row.id}:${column.key}`) && "bg-primary/15 shadow-[inset_3px_0_0_var(--color-primary)] group-hover/row:bg-primary/20",
                              multi && inRange(range, r, c) && "bg-primary/20 group-hover/row:bg-primary/25",
                              isNumericType(column.type) && "text-right tabular-nums",
                            )}
                          >
                            {isEditing ? (
                              <CellEditor
                                column={column}
                                initial={value}
                                seed={editing?.seed}
                                onCancel={(move) => stopEditing(afterEdit(r, c, move))}
                                onCommit={(next, move) => {
                                  onCommitCell(row, column, next);
                                  stopEditing(afterEdit(r, c, move));
                                }}
                              />
                            ) : (
                              <CellContent value={value} column={column} />
                            )}
                          </td>
                        );
                      })}
                      <td
                        aria-hidden="true"
                        onClick={onAddColumn}
                        title="Add a column"
                        className={cn(
                          "cursor-pointer border-b border-border",
                          highlighted ? "bg-primary/10" : "bg-card group-hover/row:bg-muted",
                        )}
                      />
                      <td
                        style={actionsStyle}
                        className={cn(
                          "sheet-actions-col sticky z-[1] border-b border-l border-border px-1 text-right",
                          highlighted ? "bg-primary/10" : "bg-card group-hover/row:bg-muted",
                        )}
                      >
                        <RowMenu
                          tabbable={activeRow === r}
                          showAsk={activeRow === r}
                          label={String(row.data[columns[0]?.key ?? ""] ?? `row ${r + 1}`)}
                          onDelete={() => onDeleteRow(row)}
                          onAsk={() => onAskAboutRow(row)}
                        />
                      </td>
                    </tr>
                  );
                })}
            {showNewRow ? (
              <tr aria-rowindex={rows.length + 2} className="group/row">
                <th
                  scope="row"
                  style={serialStyle}
                  className={cn("sticky left-0 z-[1] border-b border-border bg-card px-2 text-center text-xs font-normal tabular-nums text-muted-foreground/50 group-hover/row:bg-muted", lineR)}
                >
                  {rows.length + 1}
                </th>
                {columns.map((column, c) => {
                  const r = rows.length;
                  const isEditing = editing?.rowId === NEW_ROW && editing.colKey === column.key;
                  return (
                    <td
                      key={column.key}
                      style={cellStyle(c, widthOf(column.key))}
                      data-row={r}
                      data-col={c}
                      tabIndex={isEditing ? undefined : activeRow === r && activeCol === c ? 0 : -1}
                      {...cellEvents(r, c, isEditing, () => setEditing({ rowId: NEW_ROW, colKey: column.key }))}
                      aria-selected={multi && inRange(range, r, c) ? true : undefined}
                      aria-label={isEditing ? undefined : `New row, ${column.label}. Press Enter to type and add a row.`}
                      className={cn(
                        "max-w-[22rem] cursor-cell border-b border-border bg-card px-3 align-middle outline-none group-hover/row:bg-muted",
                        !isEditing && "select-none",
                        multi && inRange(range, r, c) && "bg-primary/20 group-hover/row:bg-primary/25",
                        lineR,
                        isEditing ? "py-[0.1875rem]" : "py-2.5",
                        "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        c === 0 && "sm:sticky sm:left-(--stick-left) sm:z-[1]",
                        isNumericType(column.type) && "text-right tabular-nums",
                      )}
                    >
                      {isEditing ? (
                        <CellEditor
                          column={column}
                          initial={undefined}
                          seed={editing?.seed}
                          onCancel={() => stopEditing({ row: r, col: c })}
                          onCommit={(next, move) => {
                            if (next !== null && next !== "") onAddRow?.(column, next);
                            stopEditing(afterEdit(r, c, move));
                          }}
                        />
                      ) : c === 0 ? (
                        <span className="flex items-center gap-1.5 whitespace-nowrap text-muted-foreground/60">
                          <Plus aria-hidden="true" className="size-3.5" />
                          Type to add a row
                        </span>
                      ) : null}
                    </td>
                  );
                })}
                <td aria-hidden="true" onClick={onAddColumn} className="cursor-pointer border-b border-border bg-card group-hover/row:bg-muted" />
                <td style={actionsStyle} className="sheet-actions-col sticky z-[1] border-b border-l border-border bg-card group-hover/row:bg-muted" />
              </tr>
            ) : null}
          </tbody>
        </table>
        {hasMore ? (
          <div ref={endRef} className="flex h-12 items-center justify-center gap-2 text-xs text-muted-foreground" aria-hidden={!loadingMore}>
            {loadingMore ? (
              <>
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                Loading more rows…
              </>
            ) : null}
          </div>
        ) : null}
      </ContextMenuTrigger>
      {selectionSummary ? (
        <div
          aria-label="Summary of the selected cells"
          className="flex flex-wrap items-center gap-x-4 gap-y-0.5 px-3 pt-2 text-xs text-muted-foreground tabular-nums"
        >
          <span>Count {SUMMARY_NUMBER.format(selectionSummary.count)}</span>
          <span>Sum <strong className="font-semibold text-foreground">{SUMMARY_NUMBER.format(selectionSummary.sum)}</strong></span>
          <span>Average {SUMMARY_NUMBER.format(selectionSummary.average)}</span>
          <span>Min {SUMMARY_NUMBER.format(selectionSummary.min)}</span>
          <span>Max {SUMMARY_NUMBER.format(selectionSummary.max)}</span>
        </div>
      ) : null}
      {moreRight ? (
        <div aria-hidden="true" style={{ right: moreRight.offset }} className="pointer-events-none absolute inset-y-px w-14 rounded-r-xl bg-linear-to-l from-card via-card/70 to-transparent">
          <div className="sticky top-[40vh] flex justify-end pr-1.5">
            <button
              type="button"
              tabIndex={-1}
              title="More columns to the right"
              onClick={() => scrollRef.current?.scrollBy({ left: Math.max(240, (scrollRef.current?.clientWidth ?? 0) * 0.7), behavior: "smooth" })}
              className="pointer-events-auto grid size-8 place-items-center pointer-coarse:size-10 rounded-full bg-background text-muted-foreground shadow-md ring-1 ring-foreground/15 transition-colors hover:text-foreground motion-reduce:transition-none"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
      </div>
      <ContextMenuContent finalFocus={() => tableRef.current?.querySelector<HTMLElement>(`td[data-row="${activeRow}"][data-col="${activeCol}"]`) ?? true}>
        {menuOpen ? cellMenuItems() : null}
      </ContextMenuContent>
      </ContextMenu>
    </TooltipProvider>
  );
}

function CellContent({ value, column }: { value: CellValue | undefined; column: Column }) {
  const text = formatCell(value, column.type, column.currency);
  if (text === "") {
    return (
      <span className="text-muted-foreground/60" aria-hidden="true">
        —
      </span>
    );
  }
  const href = cellHref(value, column.type);
  if (href) {
    const external = column.type === "url";
    return (
      <a
        href={href}
        onClick={(event) => event.stopPropagation()}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className="block truncate rounded text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        title={text}
        tabIndex={-1}
      >
        {text}
      </a>
    );
  }
  return (
    <span className="block truncate" title={text}>
      {text}
    </span>
  );
}

function HeaderCell({
  column,
  sticky,
  width,
  customWidth,
  lines,
  onResize,
  sort,
  onSort,
  onAsk,
  onRename,
  onChangeType,
  onDelete,
}: {
  column: Column;
  sticky: boolean;
  /** Width in pixels: the saved one, or the one worked out from the content. */
  width: number | undefined;
  /** The reader dragged this column to a width of their own. */
  customWidth: boolean;
  lines: boolean;
  onResize?: (px: number | null) => void;
  sort: SortState;
  onSort: (key: string) => void;
  onAsk: () => void;
  onRename: () => void;
  onChangeType: () => void;
  onDelete: () => void;
}) {
  const Icon = COLUMN_TYPE_ICONS[column.type];
  const sorted = sort?.key === column.key ? sort.dir : null;
  const numeric = isNumericType(column.type);
  const SortIcon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ChevronsUpDown;
  const cellRef = useRef<HTMLTableCellElement>(null);
  const [dragging, setDragging] = useState(false);

  /** Drag the right edge to change the width; arrow keys do the same from the keyboard; double-click resets. */
  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!onResize || !cellRef.current) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = cellRef.current.getBoundingClientRect().width;
    setDragging(true);
    const move = (e: PointerEvent) => onResize(clampWidth(startWidth + e.clientX - startX));
    const end = () => {
      setDragging(false);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  function onResizeKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!onResize || !cellRef.current) return;
    const current = cellRef.current.getBoundingClientRect().width;
    if (event.key === "ArrowRight") onResize(clampWidth(current + 16));
    else if (event.key === "ArrowLeft") onResize(clampWidth(current - 16));
    else if (event.key === "Escape" || event.key === "Delete") onResize(null);
    else return;
    event.preventDefault();
  }

  return (
    <th
      ref={cellRef}
      scope="col"
      style={cellStyle(sticky ? 0 : 1, width)}
      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}
      className={cn(
        "sticky top-0 z-10 border-b border-border bg-muted px-1 py-1 text-left text-xs font-medium text-muted-foreground",
        width === undefined && (numeric ? "min-w-28" : "min-w-36"),
        lines && "border-r",
        sticky && "sm:left-(--stick-left) sm:z-20",
        numeric && "text-right",
      )}
    >
      <div className="group/head flex items-center gap-0.5">
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onSort(column.key)}
                className={cn("flex min-h-9 min-w-0 items-center gap-1.5 rounded-md px-2 text-left text-xs font-medium text-foreground outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring/60", "flex-1", numeric && "justify-end")}
              />
            }
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{column.label}</span>
            <span className="sr-only">
              , {COLUMN_TYPE_LABELS[column.type]} column.{" "}
              {sorted ? `Sorted ${sorted === "asc" ? "ascending" : "descending"}.` : "Not sorted."} Activate to change the sort.
            </span>
            <SortIcon
              aria-hidden="true"
              className={cn(
                "size-3.5 shrink-0 transition-opacity",
                sorted ? "text-primary" : "text-muted-foreground/60 opacity-0 group-hover/head:opacity-100 group-focus-within/head:opacity-100 pointer-coarse:opacity-100",
              )}
            />
          </TooltipTrigger>
          <TooltipContent side="bottom">{COLUMN_TYPE_LABELS[column.type]} column · click to sort</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onAsk}
                aria-label={`Ask AI about the ${column.label} column`}
                className="size-7 shrink-0 text-primary hover:bg-primary/10 hover:text-primary pointer-coarse:size-9"
              />
            }
          >
            <Sparkles aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent side="bottom">Ask AI about this column</TooltipContent>
        </Tooltip>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Options for ${column.label}`}
                className="size-7 shrink-0 text-muted-foreground pointer-coarse:size-9"
              />
            }
          >
            <ChevronDown aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem className="min-h-9" onClick={onAsk}>
              <MessageSquare aria-hidden="true" />
              Ask AI about this column
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-9" onClick={onRename}>
              <Pencil aria-hidden="true" />
              Rename column
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-9" onClick={onChangeType}>
              <Icon aria-hidden="true" />
              Change type
            </DropdownMenuItem>
            {customWidth && onResize ? (
              <DropdownMenuItem className="min-h-9" onClick={() => onResize(null)}>
                <ArrowLeftRight aria-hidden="true" />
                Reset column width
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem variant="destructive" className="min-h-9" onClick={onDelete}>
              <Trash2 aria-hidden="true" />
              Delete column
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {onResize ? (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize the ${column.label} column. Drag, or use the left and right arrow keys. Double-click to reset.`}
          tabIndex={0}
          onPointerDown={startDrag}
          onKeyDown={onResizeKey}
          onDoubleClick={() => onResize(null)}
          style={{ right: 0, width: 8 }}
          className="group/resize absolute top-0 flex h-full cursor-col-resize touch-none justify-end outline-none"
        >
          <span
            aria-hidden="true"
            style={{ width: 2 }}
            className={cn(
              "h-full rounded bg-transparent transition-colors group-hover/resize:bg-primary/60 group-focus-visible/resize:bg-primary",
              dragging && "bg-primary",
            )}
          />
        </div>
      ) : null}
    </th>
  );
}

function RowMenu({
  label,
  tabbable,
  showAsk,
  onDelete,
  onAsk,
}: {
  label: string;
  tabbable: boolean;
  /** Keep the Ask AI button visible (the row being worked on); other rows reveal it on hover or focus. */
  showAsk: boolean;
  onDelete: () => void;
  onAsk: () => void;
}) {
  return (
    <div className="flex items-center justify-end">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              tabIndex={tabbable ? 0 : -1}
              onClick={onAsk}
              aria-label={`Ask AI about row ${label}`}
              className={cn(
                "size-9 max-sm:hidden text-primary hover:bg-primary/10 hover:text-primary focus-visible:opacity-100 group-hover/row:opacity-100 group-focus-within/row:opacity-100 pointer-coarse:opacity-100",
                showAsk ? "opacity-100" : "opacity-0",
              )}
            />
          }
        >
          <Sparkles aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent side="left">Ask AI about this row</TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              tabIndex={tabbable ? 0 : -1}
              aria-label={`More actions for row ${label}`}
              className="size-9 text-muted-foreground"
            />
          }
        >
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem className="min-h-9" onClick={onAsk}>
            <MessageSquare aria-hidden="true" />
            Ask AI about this row
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" className="min-h-9" onClick={onDelete}>
            <Trash2 aria-hidden="true" />
            Delete row
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
