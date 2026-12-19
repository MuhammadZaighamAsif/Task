"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * How a reader likes to see a sheet: column widths (per sheet) and cell lines.
 * Kept in this browser's localStorage; nothing here is sent to the server.
 */

export const MIN_COLUMN_WIDTH = 88;
export const MAX_COLUMN_WIDTH = 640;

const WIDTH_PREFIX = "sheetpilot:col-widths:";
const GRID_KEY = "sheetpilot:gridlines";
const EVENT = "sheetpilot:sheet-view-changed";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private mode: the change lasts until the page is reloaded.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function clampWidth(px: number): number {
  return Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, px)));
}

export function parseWidths(raw: string): Record<string, number> {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(data)) {
      if (typeof value === "number" && Number.isFinite(value)) out[key] = clampWidth(value);
    }
    return out;
  } catch {
    return {};
  }
}

/** Saved column widths in pixels, by column key, for one sheet. */
export function useColumnWidths(datasetId: string | undefined) {
  const key = datasetId ? `${WIDTH_PREFIX}${datasetId}` : null;
  const raw = useSyncExternalStore(
    subscribe,
    () => (key ? read(key) : ""),
    () => "",
  );
  const widths = useMemo(() => parseWidths(raw), [raw]);

  /** `null` puts the column back to its automatic width. */
  const setWidth = useCallback(
    (column: string, px: number | null) => {
      if (!key) return;
      const next = parseWidths(read(key));
      if (px === null) delete next[column];
      else next[column] = clampWidth(px);
      write(key, Object.keys(next).length > 0 ? JSON.stringify(next) : null);
    },
    [key],
  );

  const resetAll = useCallback(() => {
    if (key) write(key, null);
  }, [key]);

  return { widths, setWidth, resetAll, hasCustom: Object.keys(widths).length > 0 };
}

/** Lines between cells. On by default. */
export function useGridlines(): [boolean, () => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(GRID_KEY),
    () => "",
  );
  const on = raw !== "off";
  const toggle = useCallback(() => write(GRID_KEY, on ? "off" : "on"), [on]);
  return [on, toggle];
}
