"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TABLE_PAGE_SIZE, type Column, type DataRow, type RowData, type Where } from "@/lib/data/types";
import { errorMessage, fetchRows } from "./api";
import { buildWhere, type FilterChip } from "./filters";
import { pageCount } from "./format";

const PAGE_SIZE = TABLE_PAGE_SIZE;
const SEARCH_DEBOUNCE_MS = 300;

export type SortState = { key: string; dir: "asc" | "desc" } | null;

type Loaded = {
  /** The query this result answers. */
  key: string;
  rows: DataRow[];
  total: number;
  pageSize: number;
  error: string | null;
};

/** The first page, already read on the server, so the table has rows on first paint. */
export type InitialRows = { rows: DataRow[]; total: number; pageSize: number };

function queryKeyOf(search: string, sort: SortState, where: Where | null | undefined, page: number): string {
  return JSON.stringify({ search: search.trim(), sort, where, page });
}

/** Sort cycle for a header click: none -> ascending -> descending -> none. */
export function nextSort(current: SortState, key: string): SortState {
  if (!current || current.key !== key) return { key, dir: "asc" };
  if (current.dir === "asc") return { key, dir: "desc" };
  return null;
}

/**
 * Everything the table needs: debounced search, filter chips, sort, paging and
 * the rows for the current query. Local helpers let callers update rows
 * optimistically before the server confirms.
 */
export function useDatasetRows(datasetId: string, columns: readonly Column[], initial?: InitialRows) {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [chips, setChips] = useState<FilterChip[]>([]);
  const [match, setMatch] = useState<Where["match"]>("all");
  const [sort, setSort] = useState<SortState>(null);
  const [page, setPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(() =>
    initial
      ? {
          key: queryKeyOf("", null, buildWhere([], "all", columns), 1),
          rows: initial.rows,
          total: initial.total,
          pageSize: initial.pageSize,
          error: null,
        }
      : null,
  );
  // The unfiltered first page arrived with the page, so the first run of the effect below needs no request.
  const seededKey = useRef<string | null>(initial ? queryKeyOf("", null, buildWhere([], "all", columns), 1) : null);

  const where = useMemo(() => buildWhere(chips, match, columns), [chips, match, columns]);

  useEffect(() => {
    if (searchInput === search) return;
    const timer = window.setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, search]);

  const queryKey = useMemo(() => queryKeyOf(search, sort, where, page), [search, sort, where, page]);

  useEffect(() => {
    if (seededKey.current !== null) {
      const skip = seededKey.current === queryKey && reloadToken === 0;
      seededKey.current = null;
      if (skip) return;
    }
    const controller = new AbortController();
    fetchRows(datasetId, { search, sort: sort ? { key: sort.key, dir: sort.dir } : null, page, pageSize: PAGE_SIZE, where }, controller.signal)
      .then((result) => {
        const lastPage = pageCount(result.total, result.pageSize || PAGE_SIZE);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setLoaded({ key: queryKey, rows: result.rows, total: result.total, pageSize: result.pageSize || PAGE_SIZE, error: null });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded((previous) => ({
          key: queryKey,
          rows: previous?.rows ?? [],
          total: previous?.total ?? 0,
          pageSize: previous?.pageSize ?? PAGE_SIZE,
          error: errorMessage(failure),
        }));
      });
    return () => controller.abort();
    // `reloadToken` re-runs the same query on demand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetId, queryKey, reloadToken]);

  const reload = useCallback(() => setReloadToken((n) => n + 1), []);

  const updateRowLocal = useCallback((rowId: string, data: RowData) => {
    setLoaded((current) =>
      current ? { ...current, rows: current.rows.map((row) => (row.id === rowId ? { ...row, data: { ...row.data, ...data } } : row)) } : current,
    );
  }, []);

  const replaceRowLocal = useCallback((row: DataRow) => {
    setLoaded((current) => (current ? { ...current, rows: current.rows.map((r) => (r.id === row.id ? row : r)) } : current));
  }, []);

  const removeRowLocal = useCallback((rowId: string) => {
    setLoaded((current) =>
      current ? { ...current, rows: current.rows.filter((row) => row.id !== rowId), total: Math.max(0, current.total - 1) } : current,
    );
  }, []);

  const addChip = useCallback((chip: FilterChip) => {
    setChips((current) => [...current, chip]);
    setPage(1);
  }, []);
  const removeChip = useCallback((id: string) => {
    setChips((current) => current.filter((c) => c.id !== id));
    setPage(1);
  }, []);
  const clearFilters = useCallback(() => {
    setChips([]);
    setSearchInput("");
    setSearch("");
    setPage(1);
  }, []);
  const changeMatch = useCallback((value: Where["match"]) => {
    setMatch(value);
    setPage(1);
  }, []);
  const toggleSort = useCallback((key: string) => {
    setSort((current) => nextSort(current, key));
    setPage(1);
  }, []);

  const loading = loaded === null || (loaded.key !== queryKey && loaded.error === null);
  const pageSize = loaded?.pageSize ?? PAGE_SIZE;
  const total = loaded?.total ?? 0;

  return {
    searchInput,
    setSearchInput,
    chips,
    match,
    sort,
    page,
    setPage,
    pageSize,
    total,
    pages: pageCount(total, pageSize),
    rows: loaded?.rows ?? [],
    /** True until the first result arrives (show skeleton rows). */
    initialLoading: loaded === null,
    /** True while a new query is loading (dim the stale rows). */
    loading,
    error: loaded?.error ?? null,
    filtered: chips.length > 0 || search.trim() !== "",
    addChip,
    removeChip,
    clearFilters,
    setMatch: changeMatch,
    toggleSort,
    reload,
    updateRowLocal,
    replaceRowLocal,
    removeRowLocal,
  };
}
