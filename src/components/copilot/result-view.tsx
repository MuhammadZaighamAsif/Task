"use client";

import { Fragment, useState, type ReactNode } from "react";
import { AreaChart, BarChart3, BarChartHorizontal, Check, Download, Filter as FilterIcon, LineChart, Maximize2, Pin, PieChart, Table2 } from "lucide-react";
import { toast } from "sonner";
import type { Column, QueryResult } from "@/lib/data/types";
import { formatNumber } from "@/lib/ai/data-copilot";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { availableKinds, buildChart, formatGroupKey, formatGroupValue, withKind, type ChartKind, type ChartSpec } from "./chart-data";
import { ChartView } from "./chart-view";
import { formatCell, rowsLabel } from "./format";
import { useCurrentDatasetId } from "@/components/data/current-dataset";
import { errorMessage, pinChart } from "@/components/data/api";
import { notifyPinsChanged, showRowsInTable } from "@/components/data/events";
import { formatValueResult, resultFilename, resultToCsv } from "./result-text";

const PREVIEW_ROWS = 10;
const MAX_COLUMNS = 6;

function isNumeric(column: Column): boolean {
  return column.type === "number" || column.type === "currency";
}

function Empty({ children }: { children: string }) {
  return <p className="rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">{children}</p>;
}

/** The first rows of a result as a small scrollable table. */
function RowsTable({ rows, columns, caption }: { rows: Extract<QueryResult, { kind: "rows" }>["rows"]; columns: readonly Column[]; caption: string }) {
  return (
    <div className="max-h-64 overflow-auto overscroll-contain rounded-lg border border-border" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-muted text-muted-foreground">
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={`px-2.5 py-1.5 font-medium whitespace-nowrap ${isNumeric(column) ? "text-right" : ""}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border">
              {columns.map((column) => (
                <td key={column.key} className={`max-w-[12rem] truncate px-2.5 py-1.5 ${isNumeric(column) ? "text-right tabular-nums" : ""}`}>
                  {formatCell(row.data[column.key], column.type, column.currency)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One matching row, every column, as label and value pairs ("tell me about Imran Butt"). */
function RowDetail({ row, columns }: { row: Extract<QueryResult, { kind: "rows" }>["rows"][number]; columns: readonly Column[] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-lg border border-border bg-background px-3 py-2.5 text-sm">
      {columns.map((column) => (
        <Fragment key={column.key}>
          <dt className="text-xs text-muted-foreground">{column.label}</dt>
          <dd className={cn("min-w-0 break-words", isNumeric(column) && "tabular-nums")}>
            {formatCell(row.data[column.key], column.type, column.currency)}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

function RowsResult({ result }: { result: Extract<QueryResult, { kind: "rows" }> }) {
  const columns: Column[] = result.columns.slice(0, MAX_COLUMNS);
  const rows = result.rows.slice(0, PREVIEW_ROWS);

  if (result.total === 0 || rows.length === 0) return <Empty>No rows match.</Empty>;
  // A single row is easier to read as a card with every field than as a wide, cut-off table.
  if (result.total === 1 && rows.length === 1) return <RowDetail row={rows[0]} columns={result.columns} />;

  const hidden = result.total - rows.length;
  const hiddenColumns = result.columns.length - columns.length;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <RowsTable rows={rows} columns={columns} caption={`${rowsLabel(result.total)} matched`} />
      <p className="text-xs text-muted-foreground">
        {result.scope ? `Where ${result.scope}. ` : ""}
        {hidden > 0
          ? `Showing ${formatNumber(rows.length)} of ${formatNumber(result.total)}. Use the table's search and filters to see all of them.`
          : `${rowsLabel(result.total)}.`}
        {hiddenColumns > 0 ? ` ${formatNumber(hiddenColumns)} more ${hiddenColumns === 1 ? "column is" : "columns are"} in the table.` : ""}
      </p>
    </div>
  );
}

/** How much of the table an answer was worked out from: code-counted, so it can be trusted at a glance. */
function Basis({ matched, outOf }: { matched?: number; outOf?: number }) {
  if (matched === undefined || outOf === undefined) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {matched === outOf ? `Calculated from all ${formatNumber(outOf)} rows` : `Calculated from ${formatNumber(matched)} of ${formatNumber(outOf)} rows`}
    </p>
  );
}

function ValueResult({ result }: { result: Extract<QueryResult, { kind: "value" }> }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-background px-4 py-3.5 shadow-xs">
      <p className="text-xs font-medium text-muted-foreground">{result.label}</p>
      <p className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">{formatValueResult(result)}</p>
      <Basis matched={result.matched} outOf={result.outOf} />
    </div>
  );
}

export function GroupsTable({ result }: { result: Extract<QueryResult, { kind: "groups" }> }) {
  return (
    <div className="max-h-64 overflow-auto overscroll-contain rounded-lg border border-border" tabIndex={0} role="region" aria-label={result.label}>
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">{result.label}</caption>
        <thead className="sticky top-0 bg-muted text-muted-foreground">
          <tr>
            <th scope="col" className="px-2.5 py-1.5 font-medium">
              {result.groupColumn?.label ?? "Group"}
            </th>
            <th scope="col" className="px-2.5 py-1.5 text-right font-medium">
              {result.fn === "count" ? "Rows" : (result.valueColumn?.label ?? "Value")}
            </th>
          </tr>
        </thead>
        <tbody>
          {result.groups.map((group, i) => (
            <tr key={`${String(group.key)}-${i}`} className="border-t border-border">
              <td className="max-w-[12rem] truncate px-2.5 py-1.5" title={formatGroupKey(result, group.key)}>
                {formatGroupKey(result, group.key)}
              </td>
              <td className="px-2.5 py-1.5 text-right tabular-nums">{formatGroupValue(result, group.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type View = "table" | "chart";

const KIND_LABELS: Record<ChartKind, { label: string; Icon: typeof BarChart3 }> = {
  bars: { label: "Bars", Icon: BarChartHorizontal },
  columns: { label: "Columns", Icon: BarChart3 },
  line: { label: "Line", Icon: LineChart },
  area: { label: "Area", Icon: AreaChart },
  donut: { label: "Donut", Icon: PieChart },
};

const SEGMENT_BUTTON =
  "inline-flex h-11 items-center gap-1.5 rounded-md px-3 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:h-7";

/** A row of mutually exclusive choices, drawn as one pill. Every button keeps a 44px touch target on phones. */
function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  iconOnly = false,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; Icon: typeof Table2 }[];
  onChange: (value: T) => void;
  iconOnly?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg bg-muted p-0.5">
      {options.map(({ value: option, label: text, Icon }) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          aria-label={iconOnly ? text : undefined}
          title={iconOnly ? text : undefined}
          onClick={() => onChange(option)}
          className={cn(
            SEGMENT_BUTTON,
            iconOnly && "w-11 justify-center px-0 lg:w-8",
            value === option ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-3.5" aria-hidden />
          {iconOnly ? null : text}
        </button>
      ))}
    </div>
  );
}

/** The table or the chart of one result, with the ways to draw it. Used inline and, larger, in the expanded view. */
function ChartPanel({
  chart,
  kinds,
  kind,
  onKind,
  view,
  onView,
  table,
  size,
  onExpand,
}: {
  chart: ChartSpec;
  kinds: ChartKind[];
  kind: ChartKind;
  onKind: (kind: ChartKind) => void;
  view: View;
  onView: (view: View) => void;
  table: ReactNode;
  size: "small" | "large";
  onExpand?: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Show as"
          value={view}
          onChange={onView}
          options={[
            { value: "table", label: "Table", Icon: Table2 },
            { value: "chart", label: "Chart", Icon: BarChart3 },
          ]}
        />
        {view === "chart" && kinds.length > 1 ? (
          <Segmented label="Chart type" value={kind} onChange={onKind} iconOnly options={kinds.map((k) => ({ value: k, ...KIND_LABELS[k] }))} />
        ) : null}
        {onExpand ? (
          <button
            type="button"
            onClick={onExpand}
            className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 lg:h-7"
          >
            <Maximize2 className="size-3.5" aria-hidden />
            Expand
            <span className="sr-only"> this chart or table</span>
          </button>
        ) : null}
      </div>
      {view === "chart" ? <ChartView spec={withKind(chart, kind)} size={size} showTitle={size === "small"} /> : table}
    </div>
  );
}

/** A result that can be a chart: the same numbers as a table or as a chart, one tap apart, and expandable. */
export function Switchable({
  result,
  defaultView,
  table,
  initialKind = null,
  onKindChange,
}: {
  result: QueryResult;
  defaultView: View;
  table: ReactNode;
  /** The chart type to start with (a pinned chart remembers it). */
  initialKind?: ChartKind | null;
  /** Called when the person picks a chart type. */
  onKindChange?: (kind: ChartKind) => void;
}) {
  const chart = buildChart(result);
  const [view, setView] = useState<View>(defaultView);
  const [kind, setKind] = useState<ChartKind | null>(initialKind);
  const [expanded, setExpanded] = useState(false);
  if (!chart) return <>{table}</>;

  const kinds = availableKinds(chart);
  // The person's pick if it still suits this data, else the chart's own best.
  const chosen = kind && kinds.includes(kind) ? kind : chart.kind;
  const pick = (next: ChartKind) => {
    setKind(next);
    onKindChange?.(next);
  };
  const shared = { chart, kinds, kind: chosen, onKind: pick, view, onView: setView, table };
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-background px-3 py-2.5">
      <ChartPanel {...shared} size="small" onExpand={() => setExpanded(true)} />
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="max-h-[90vh] gap-3 overflow-y-auto sm:max-w-4xl">
          <DialogHeader className="pr-8">
            <DialogTitle className="text-base">{chart.title}</DialogTitle>
            <DialogDescription>Hover or tap a part of the chart to see its value.</DialogDescription>
          </DialogHeader>
          <ChartPanel {...shared} size="large" />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function GroupsResult({ result }: { result: Extract<QueryResult, { kind: "groups" }> }) {
  if (result.groups.length === 0) return <Empty>Nothing to group.</Empty>;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Switchable result={result} defaultView="chart" table={<GroupsTable result={result} />} />
      <Basis matched={result.matched} outOf={result.outOf} />
    </div>
  );
}

function CompareResult({ result }: { result: Extract<QueryResult, { kind: "compare" }> }) {
  const columns = result.columns.slice(0, MAX_COLUMNS);
  const rows = result.rows.slice(0, PREVIEW_ROWS);
  const hidden = result.total - rows.length;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="rounded-lg border border-border bg-background px-4 py-3">
        <p className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">{formatNumber(result.total)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {result.mode === "only_in_other" ? "values only in the other sheet" : result.mode === "in_both" ? "rows found in both sheets" : "rows with no match in the other sheet"}
        </p>
      </div>
      {result.mode === "only_in_other" ? (
        result.values.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <ul className="flex flex-wrap gap-1.5" aria-label="Values only in the other sheet">
              {result.values.map((value, i) => (
                <li key={`${value}-${i}`} className="max-w-full truncate rounded-md border border-border bg-muted/50 px-2 py-1 text-xs" title={value}>
                  {value}
                </li>
              ))}
            </ul>
            {result.total > result.values.length ? (
              <p className="text-xs text-muted-foreground">Showing {formatNumber(result.values.length)} of {formatNumber(result.total)}.</p>
            ) : null}
          </div>
        ) : null
      ) : rows.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <RowsTable rows={rows} columns={columns} caption={`${rowsLabel(result.total)} in this comparison`} />
          {hidden > 0 ? (
            <p className="text-xs text-muted-foreground">
              Showing {formatNumber(rows.length)} of {formatNumber(result.total)}. Use the table&apos;s search and filters to see all of them.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const ACTION_BUTTON =
  "inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground shadow-xs outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 lg:min-h-8";

export function downloadCsv(result: QueryResult): void {
  const csv = resultToCsv(result);
  if (!csv) return;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = resultFilename("label" in result ? result.label : "answer");
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** What to do with an answer: look at the rows behind it in the table, or take it into a spreadsheet. */
function ResultActions({ result }: { result: QueryResult }) {
  const datasetId = useCurrentDatasetId();
  const [pinned, setPinned] = useState(false);
  // A chart that groups values can be kept on the sheet; answers saved before this existed carry no question to keep.
  const pinPlan = result.kind === "groups" ? result.plan : undefined;
  const canPin = datasetId !== null && pinPlan !== undefined && result.kind === "groups" && result.groups.length >= 2;
  const where = result.kind === "compare" ? undefined : result.where;
  // The table's filter builder has no "one of" filter; those answers stay as they are.
  const canShow = datasetId !== null && where !== undefined && where.filters.every((filter) => filter.op !== "in");
  const canDownload = resultToCsv(result) !== null;
  if (!canShow && !canDownload && !canPin) return null;

  async function pin() {
    if (!datasetId || !pinPlan || result.kind !== "groups") return;
    try {
      await pinChart(datasetId, { title: result.label.slice(0, 120), plan: pinPlan });
      setPinned(true);
      notifyPinsChanged(datasetId);
      toast.success("Pinned to this sheet");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const partial = result.kind === "rows" && result.total > result.rows.length;
  return (
    <div className="flex flex-wrap gap-1.5">
      {canShow && datasetId && where ? (
        <button type="button" className={ACTION_BUTTON} onClick={() => showRowsInTable(datasetId, where)}>
          <FilterIcon aria-hidden="true" className="size-3.5" />
          Show these rows in the table
        </button>
      ) : null}
      {canPin ? (
        <button type="button" className={ACTION_BUTTON} onClick={() => void pin()} disabled={pinned}>
          {pinned ? <Check aria-hidden="true" className="size-3.5" /> : <Pin aria-hidden="true" className="size-3.5" />}
          {pinned ? "Pinned to this sheet" : "Pin to sheet"}
        </button>
      ) : null}
      {canDownload ? (
        <button
          type="button"
          className={ACTION_BUTTON}
          onClick={() => downloadCsv(result)}
          title={partial ? `Includes the ${formatNumber(result.kind === "rows" ? result.rows.length : 0)} rows shown here. Use the table's Export for all of them.` : undefined}
        >
          <Download aria-hidden="true" className="size-3.5" />
          Download CSV
        </button>
      ) : null}
    </div>
  );
}

/** A computed answer, rendered inline in the conversation. */
export function ResultView({ result }: { result: QueryResult }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ResultBody result={result} />
      <ResultActions result={result} />
    </div>
  );
}

function ResultBody({ result }: { result: QueryResult }) {
  switch (result.kind) {
    case "rows":
      return result.total === 0 || result.rows.length === 0 ? (
        <RowsResult result={result} />
      ) : (
        <Switchable result={result} defaultView="table" table={<RowsResult result={result} />} />
      );
    case "value":
      return <ValueResult result={result} />;
    case "groups":
      return <GroupsResult result={result} />;
    case "compare":
      return <CompareResult result={result} />;
  }
}
