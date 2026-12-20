"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { TABLE_FILTER_EVENT, TABLE_PAGE_SIZE, type Column, type DataRow, type RowData, type TableFilterDetail, type Where } from "@/lib/data/types";
import { errorMessage, fetchRows } from "./api";
import { buildWhere, whereToChips, type FilterChip } from "./filters";

const CHUNK_SIZE = TABLE_PAGE_SIZE;
const SEARCH_DEBOUNCE_MS = 300;

export type SortState = { key: string; dir: "asc" | "desc" } | null;

type Loaded = {
  /** The query this result answers. */
  key: string;
  rows: DataRow[];
  total: number;
  error: string | null;
  /** The next chunk is on its way. */
  more: boolean;
  moreError: string | null;
};

/** The first chunk, already read on the server, so the table has rows on first paint. */
export type InitialRows = { rows: DataRow[]; total: number; pageSize: number };

function queryKeyOf(search: string, sort: SortState, where: Where | null | undefined): string {
  return JSON.stringify({ search: search.trim(), sort, where });
}

/** Sort cycle for a header click: none -> ascending -> descending -> none. */
export function nextSort(current: SortState, key: string): SortState {
  if (!current || current.key !== key) return { key, dir: "asc" };
  if (current.dir === "asc") return { key, dir: "desc" };
  return null;
}

/** Adds the rows of a later chunk, skipping any the table already shows. */
export function appendRows(current: readonly DataRow[], incoming: readonly DataRow[]): DataRow[] {
  const seen = new Set(current.map((row) => row.id));
  return [...current, ...incoming.filter((row) => !seen.has(row.id))];
}

/**
 * Everything the table needs: debounced search, filter chips, sort and the rows
 * for the current query. The sheet reads as one continuous list: the first chunk
 * arrives with the page and the next chunks are appended as the reader scrolls.
 * Local helpers let callers update rows optimistically before the server confirms.
 */
export function useDatasetRows(datasetId: string, columns: readonly Column[], initial?: InitialRows) {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [chips, setChips] = useState<FilterChip[]>([]);
  const [match, setMatch] = useState<Where["match"]>("all");
  const [sort, setSort] = useState<SortState>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(() =>
    initial
      ? {
          key: queryKeyOf("", null, buildWhere([], "all", columns)),
          rows: initial.rows,
          total: initial.total,
          error: null,
          more: false,
          moreError: null,
        }
      : null,
  );
  // The unfiltered first chunk arrived with the page, so the first run of the effect below needs no request.
  const seededKey = useRef<string | null>(initial ? queryKeyOf("", null, buildWhere([], "all", columns)) : null);
  const moreController = useRef<AbortController | null>(null);

  const where = useMemo(() => buildWhere(chips, match, columns), [chips, match, columns]);

  useEffect(() => {
    if (searchInput === search) return;
    const timer = window.setTimeout(() => setSearch(searchInput), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, search]);

  const queryKey = useMemo(() => queryKeyOf(search, sort, where), [search, sort, where]);

  useEffect(() => {
    if (seededKey.current !== null) {
      const skip = seededKey.current === queryKey && reloadToken === 0;
      seededKey.current = null;
      if (skip) return;
    }
    const controller = new AbortController();
    fetchRows(
      datasetId,
      { search, sort: sort ? { key: sort.key, dir: sort.dir } : null, page: 1, pageSize: CHUNK_SIZE, where },
      controller.signal,
    )
      .then((result) => {
        setLoaded({ key: queryKey, rows: result.rows, total: result.total, error: null, more: false, moreError: null });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded((previous) => ({
          key: queryKey,
          rows: previous?.rows ?? [],
          total: previous?.total ?? 0,
          error: errorMessage(failure),
          more: false,
          moreError: null,
        }));
      });
    return () => {
      controller.abort();
      moreController.current?.abort();
      moreController.current = null;
    };
    // `reloadToken` re-runs the same query on demand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetId, queryKey, reloadToken]);

  const reload = useCallback(() => setReloadToken((n) => n + 1), []);

  const current = loaded && loaded.key === queryKey && !loaded.error ? loaded : null;
  const hasMore = current !== null && current.rows.length < current.total;
  const loadingMore = current?.more ?? false;
  const loadedCount = current?.rows.length ?? 0;

  /** Appends the next chunk of the current query. Safe to call repeatedly; one request runs at a time. */
  const loadMore = useCallback((retry: boolean = false) => {
    if (!current || current.more || current.rows.length >= current.total) return;
    // After a failure, wait for the reader to press "Try again" instead of asking over and over.
    if (current.moreError && !retry) return;
    const key = current.key;
    const controller = new AbortController();
    moreController.current = controller;
    setLoaded((value) => (value && value.key === key ? { ...value, more: true, moreError: null } : value));
    fetchRows(
      datasetId,
      { search, sort: sort ? { key: sort.key, dir: sort.dir } : null, page: 1, offset: loadedCount, pageSize: CHUNK_SIZE, where },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setLoaded((value) => {
          if (!value || value.key !== key) return value;
          const rows = appendRows(value.rows, result.rows);
          // Rows are still missing but nothing new came back: stop here and offer a retry, rather than asking forever.
          const stuck = rows.length === value.rows.length && result.total > rows.length;
          return {
            ...value,
            rows,
            total: result.total,
            more: false,
            moreError: stuck ? "We couldn't load the rest of the rows." : null,
          };
        });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded((value) => (value && value.key === key ? { ...value, more: false, moreError: errorMessage(failure) } : value));
      });
  }, [current, datasetId, search, sort, where, loadedCount]);

  // Stable wrappers: the table watches `loadNext` to know when to rebuild its scroll observer.
  const loadNext = useCallback(() => loadMore(), [loadMore]);
  const retryLoadMore = useCallback(() => loadMore(true), [loadMore]);

  const updateRowLocal = useCallback((rowId: string, data: RowData) => {
    setLoaded((value) =>
      value ? { ...value, rows: value.rows.map((row) => (row.id === rowId ? { ...row, data: { ...row.data, ...data } } : row)) } : value,
    );
  }, []);

  const replaceRowLocal = useCallback((row: DataRow) => {
    setLoaded((value) => (value ? { ...value, rows: value.rows.map((r) => (r.id === row.id ? row : r)) } : value));
  }, []);

  const removeRowLocal = useCallback((rowId: string) => {
    setLoaded((value) =>
      value ? { ...value, rows: value.rows.filter((row) => row.id !== rowId), total: Math.max(0, value.total - 1) } : value,
    );
  }, []);

  /** Puts a row the server just created at the end of the table (valid only when every row is loaded and the order is the sheet's own). */
  const appendRowLocal = useCallback((row: DataRow) => {
    setLoaded((value) => (value ? { ...value, rows: appendRows(value.rows, [row]), total: value.total + 1 } : value));
  }, []);

  // "Show these rows" under an assistant answer puts that answer's filters on this table.
  useEffect(() => {
    function onShow(event: Event) {
      const detail = (event as CustomEvent<TableFilterDetail | undefined>).detail;
      if (!detail || detail.datasetId !== datasetId) return;
      const next = whereToChips(detail.where, columns);
      if (!next) {
        toast.info("The table's filters can't show this one. Ask the assistant to list the rows instead.");
        return;
      }
      setChips(next);
      setMatch(detail.where.match);
      setSearchInput("");
      setSearch("");
    }
    window.addEventListener(TABLE_FILTER_EVENT, onShow);
    return () => window.removeEventListener(TABLE_FILTER_EVENT, onShow);
  }, [datasetId, columns]);

  const addChip = useCallback((chip: FilterChip) => setChips((value) => [...value, chip]), []);
  const removeChip = useCallback((id: string) => setChips((value) => value.filter((c) => c.id !== id)), []);
  const clearFilters = useCallback(() => {
    setChips([]);
    setSearchInput("");
    setSearch("");
  }, []);
  /** A column was removed: drop any sort or filter that points at it. */
  const forgetColumn = useCallback((key: string) => {
    setSort((value) => (value?.key === key ? null : value));
    setChips((value) => value.filter((chip) => chip.column !== key));
  }, []);
  const toggleSort = useCallback((key: string) => setSort((value) => nextSort(value, key)), []);

  const loading = loaded === null || (loaded.key !== queryKey && loaded.error === null);
  const total = loaded?.total ?? 0;

  return {
    searchInput,
    setSearchInput,
    chips,
    match,
    sort,
    total,
    rows: loaded?.rows ?? [],
    /** True until the first result arrives (show skeleton rows). */
    initialLoading: loaded === null,
    /** True while a new query is loading (dim the stale rows). */
    loading,
    /** More rows exist on the server than the table shows yet. */
    hasMore,
    loadingMore,
    loadMore: loadNext,
    retryLoadMore,
    loadMoreError: current?.moreError ?? null,
    error: loaded?.error ?? null,
    filtered: chips.length > 0 || search.trim() !== "",
    addChip,
    removeChip,
    clearFilters,
    setMatch,
    toggleSort,
    forgetColumn,
    reload,
    updateRowLocal,
    replaceRowLocal,
    removeRowLocal,
    appendRowLocal,
  };
}
