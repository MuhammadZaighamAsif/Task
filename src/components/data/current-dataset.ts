"use client";

import { useSyncExternalStore } from "react";

/**
 * Which spreadsheet is open right now. The page that shows a table announces it, so the
 * floating assistant (which lives in the layout, outside the page) knows which table to
 * talk about without reading the id out of the address.
 */
let current: string | null = null;
const listeners = new Set<() => void>();

export function setCurrentDataset(id: string | null): void {
  if (current === id) return;
  current = id;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The id of the open spreadsheet, or null on any other page. */
export function useCurrentDatasetId(): string | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
