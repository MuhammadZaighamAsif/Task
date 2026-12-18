"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronsUpDown, Loader2, MessageSquare, MoreHorizontal, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { CellValue, Column, DataRow } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { CellEditor } from "./cell-editor";
import { COLUMN_TYPE_ICONS } from "./column-icons";
import { cellHref, COLUMN_TYPE_LABELS, formatCell, isNumericType } from "./format";
import type { SortState } from "./use-dataset-rows";

type Props = {
  columns: Column[];
  rows: DataRow[];
  sort: SortState;
  onSort: (key: string) => void;
  initialLoading: boolean;
  /** Dim the rows while a new query loads. */
  dim: boolean;
  highlightIds?: ReadonlySet<string>;
  onCommitCell: (row: DataRow, column: Column, value: CellValue) => void;
  onDeleteRow: (row: DataRow) => void;
  onAskAboutRow: (row: DataRow) => void;
  onAskAboutColumn: (column: Column) => void;
  /** More rows exist on the server; the table asks for them as the reader nears the bottom. */
  hasMore?: boolean;
  loadingMore?: boolean;
  onReachEnd?: () => void;
  onRenameColumn: (column: Column) => void;
  onChangeColumnType: (column: Column) => void;
  /** Opens the "add a column" dialog (the "+" header and the empty cells beside the data). */
  onAddColumn: () => void;
  /** Show an empty row after the last one; typing into it adds a row. Only when the whole sheet is loaded. */
  canAddRow?: boolean;
  onAddRow?: (column: Column, value: CellValue) => void;
};

type CellRef = { row: number; col: number };

/** Stands in for a row id while the empty "new row" at the bottom is being typed into. */
const NEW_ROW = "__new__";

/** Width of the row-number column; the first data column sticks just to its right. */
const SERIAL_WIDTH = "3rem";
const serialStyle = { width: SERIAL_WIDTH, minWidth: SERIAL_WIDTH } as const;
const afterSerial = { left: SERIAL_WIDTH } as const;
/** Room for the "Ask AI" and "more" buttons at the end of each row. */
const actionsStyle = { width: "5.5rem", minWidth: "5.5rem" } as const;

export function DataTable({
  columns,
  rows,
  sort,
  onSort,
  initialLoading,
  dim,
  highlightIds,
  onCommitCell,
  onDeleteRow,
  onAskAboutRow,
  onAskAboutColumn,
  hasMore = false,
  loadingMore = false,
  onReachEnd,
  onRenameColumn,
  onChangeColumnType,
  onAddColumn,
  canAddRow = false,
  onAddRow,
}: Props) {
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<CellRef>({ row: 0, col: 0 });
  const [editing, setEditing] = useState<{ rowId: string; colKey: string } | null>(null);
  // The rows can shrink (filters, deletes); keep one cell reachable with Tab.
  const showNewRow = canAddRow && !initialLoading && onAddRow !== undefined;
  const rowCount = rows.length + (showNewRow ? 1 : 0);
  const activeRow = Math.min(active.row, Math.max(0, rowCount - 1));
  const activeCol = Math.min(active.col, Math.max(0, columns.length - 1));

  const focusCell = useCallback((row: number, col: number) => {
    const target = tableRef.current?.querySelector<HTMLElement>(`td[data-row="${row}"][data-col="${col}"]`);
    target?.focus();
  }, []);

  const stopEditing = useCallback(
    (refocus: CellRef) => {
      setEditing(null);
      window.setTimeout(() => focusCell(refocus.row, refocus.col), 0);
    },
    [focusCell],
  );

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

  function onGridKeyDown(event: React.KeyboardEvent<HTMLTableSectionElement>) {
    const cell = event.target;
    if (editing || !(cell instanceof HTMLElement) || cell.tagName !== "TD" || cell.dataset.row === undefined) return;
    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    const lastRow = rowCount - 1;
    const lastCol = columns.length - 1;
    const move = (r: number, c: number) => {
      event.preventDefault();
      focusCell(Math.max(0, Math.min(lastRow, r)), Math.max(0, Math.min(lastCol, c)));
    };
    switch (event.key) {
      case "ArrowDown":
        if (row >= lastRow && hasMore) onReachEnd?.();
        return move(row + 1, col);
      case "ArrowUp":
        return move(row - 1, col);
      case "ArrowRight":
        return move(row, col + 1);
      case "ArrowLeft":
        return move(row, col - 1);
      case "Home":
        return move(row, 0);
      case "End":
        return move(row, lastCol);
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

  return (
    <TooltipProvider delay={300}>
      <div ref={scrollRef} className="relative max-h-[70dvh] overflow-auto rounded-xl bg-card ring-1 ring-foreground/10" tabIndex={-1}>
        <table ref={tableRef} role="grid" aria-rowcount={rowCount + 1} className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                style={serialStyle}
                className="sticky left-0 top-0 z-30 border-b border-border bg-muted px-2 text-center text-xs font-medium text-muted-foreground"
              >
                <span aria-hidden="true">#</span>
                <span className="sr-only">Row number</span>
              </th>
              {columns.map((column, index) => (
                <HeaderCell
                  key={column.key}
                  column={column}
                  sticky={index === 0}
                  sort={sort}
                  onSort={onSort}
                  onAsk={() => onAskAboutColumn(column)}
                  onRename={() => onRenameColumn(column)}
                  onChangeType={() => onChangeColumnType(column)}
                />
              ))}
              <th scope="col" className="sticky top-0 z-10 min-w-40 border-b border-border bg-muted px-1 py-1">
                <button
                  type="button"
                  onClick={onAddColumn}
                  className="flex min-h-9 w-full items-center gap-1.5 rounded-md px-2 text-left text-xs font-medium text-muted-foreground outline-none hover:bg-background/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  Add column
                </button>
              </th>
              <th scope="col" style={actionsStyle} className="sticky top-0 z-10 border-b border-border bg-muted px-2">
                <span className="sr-only">Row actions</span>
              </th>
            </tr>
          </thead>
          <tbody onKeyDown={onGridKeyDown} className={cn("transition-opacity", dim && "opacity-60")} aria-busy={dim || undefined}>
            {initialLoading
              ? Array.from({ length: 8 }, (_, r) => (
                  <tr key={r}>
                    <td style={serialStyle} className="sticky left-0 border-b border-border bg-card px-2" />
                    {columns.map((column, c) => (
                      <td
                        key={column.key}
                        style={c === 0 ? afterSerial : undefined}
                        className={cn("border-b border-border px-3 py-3", c === 0 && "sticky bg-card")}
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
                            style={c === 0 ? afterSerial : undefined}
                            data-row={r}
                            data-col={c}
                            tabIndex={isEditing ? undefined : activeRow === r && activeCol === c ? 0 : -1}
                            onFocus={() => setActive({ row: r, col: c })}
                            onClick={() => {
                              if (!isEditing) setEditing({ rowId: row.id, colKey: column.key });
                            }}
                            aria-label={isEditing ? undefined : `${column.label}: ${formatCell(value, column.type, column.currency) || "empty"}. Press Enter to edit.`}
                            className={cn(
                              "max-w-[22rem] cursor-text border-b border-border px-3 py-2.5 align-middle outline-none",
                              "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                              c === 0 && "sticky z-[1] font-medium",
                              highlighted ? "bg-primary/10" : "bg-card group-hover/row:bg-muted",
                              isNumericType(column.type) && "text-right tabular-nums",
                            )}
                          >
                            {isEditing ? (
                              <CellEditor
                                column={column}
                                initial={value}
                                onCancel={() => stopEditing({ row: r, col: c })}
                                onCommit={(next) => {
                                  onCommitCell(row, column, next);
                                  stopEditing({ row: r, col: c });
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
                        className={cn(
                          "border-b border-border px-1 text-right",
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
                  className="sticky left-0 z-[1] border-b border-border bg-card px-2 text-center text-xs font-normal tabular-nums text-muted-foreground/50 group-hover/row:bg-muted"
                >
                  {rows.length + 1}
                </th>
                {columns.map((column, c) => {
                  const r = rows.length;
                  const isEditing = editing?.rowId === NEW_ROW && editing.colKey === column.key;
                  return (
                    <td
                      key={column.key}
                      style={c === 0 ? afterSerial : undefined}
                      data-row={r}
                      data-col={c}
                      tabIndex={isEditing ? undefined : activeRow === r && activeCol === c ? 0 : -1}
                      onFocus={() => setActive({ row: r, col: c })}
                      onClick={() => {
                        if (!isEditing) setEditing({ rowId: NEW_ROW, colKey: column.key });
                      }}
                      aria-label={isEditing ? undefined : `New row, ${column.label}. Press Enter to type and add a row.`}
                      className={cn(
                        "max-w-[22rem] cursor-text border-b border-border bg-card px-3 py-2.5 align-middle outline-none group-hover/row:bg-muted",
                        "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        c === 0 && "sticky z-[1]",
                        isNumericType(column.type) && "text-right tabular-nums",
                      )}
                    >
                      {isEditing ? (
                        <CellEditor
                          column={column}
                          initial={undefined}
                          onCancel={() => stopEditing({ row: r, col: c })}
                          onCommit={(next) => {
                            if (next !== null && next !== "") onAddRow?.(column, next);
                            stopEditing({ row: r, col: c });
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
                <td className="border-b border-border bg-card group-hover/row:bg-muted" />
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
      </div>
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
  sort,
  onSort,
  onAsk,
  onRename,
  onChangeType,
}: {
  column: Column;
  sticky: boolean;
  sort: SortState;
  onSort: (key: string) => void;
  onAsk: () => void;
  onRename: () => void;
  onChangeType: () => void;
}) {
  const Icon = COLUMN_TYPE_ICONS[column.type];
  const sorted = sort?.key === column.key ? sort.dir : null;
  const numeric = isNumericType(column.type);
  const SortIcon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ChevronsUpDown;
  return (
    <th
      scope="col"
      style={sticky ? afterSerial : undefined}
      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}
      className={cn(
        "sticky top-0 z-10 min-w-44 border-b border-border bg-muted px-1 py-1 text-left text-xs font-medium text-muted-foreground",
        sticky && "z-20",
        numeric && "text-right",
      )}
    >
      <div className={cn("flex items-center gap-0.5", numeric && "flex-row-reverse")}>
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onSort(column.key)}
                className="flex min-h-9 min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 text-left text-xs font-medium text-foreground outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring/60"
              />
            }
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{column.label}</span>
            <span className="sr-only">
              , {COLUMN_TYPE_LABELS[column.type]} column.{" "}
              {sorted ? `Sorted ${sorted === "asc" ? "ascending" : "descending"}.` : "Not sorted."} Activate to change the sort.
            </span>
            <SortIcon aria-hidden="true" className={cn("ml-auto size-3.5 shrink-0", sorted ? "text-primary" : "text-muted-foreground/60")} />
          </TooltipTrigger>
          <TooltipContent side="bottom">{COLUMN_TYPE_LABELS[column.type]} column</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onAsk}
                aria-label={`Ask AI about the ${column.label} column`}
                className="size-9 shrink-0 text-primary hover:bg-primary/10 hover:text-primary"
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
                className="size-9 shrink-0 text-muted-foreground"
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
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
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
                "size-9 text-primary hover:bg-primary/10 hover:text-primary focus-visible:opacity-100 group-hover/row:opacity-100 group-focus-within/row:opacity-100 pointer-coarse:opacity-100",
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
