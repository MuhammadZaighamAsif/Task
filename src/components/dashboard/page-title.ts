"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * The name of the page's main subject (a spreadsheet's name), published by the
 * page so the top bar can show it without another query. The layout sits
 * outside the page, so it cannot read it from props. `key` (the spreadsheet's
 * slug) lets readers ignore a title that belongs to the page you just left.
 */
type PageTitle = { key: string; title: string };

let current: PageTitle | null = null;
const listeners = new Set<() => void>();

function setPageTitle(next: PageTitle | null): void {
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The title published for `key`, or null when the open page published none (or another one's). */
export function usePageTitleFor(key: string | null): string | null {
  const published = useSyncExternalStore(subscribe, () => current, () => null);
  return key !== null && published?.key === key ? published.title : null;
}

/** Publish `title` while the calling page is mounted (and as it changes, e.g. on rename). */
export function usePublishPageTitle(key: string, title: string): void {
  useEffect(() => {
    setPageTitle({ key, title });
    return () => setPageTitle(null);
  }, [key, title]);
}
