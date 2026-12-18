"use client";

import { useSyncExternalStore } from "react";
import { SIDEBAR_ATTRIBUTE, SIDEBAR_STORAGE_KEY } from "./sidebar-styles";

/**
 * Desktop sidebar collapse state, persisted in localStorage.
 *
 * The visual state is driven by a `data-sidebar="collapsed"` attribute on <html>
 * (CSS `in-data-[sidebar=collapsed]:` variants), which an inline script in the
 * dashboard layout sets before first paint, so there is no flash. React only
 * reads the value (via `useSyncExternalStore`) for the toggle button and tooltips.
 */
const STORAGE_KEY = SIDEBAR_STORAGE_KEY;
const ATTRIBUTE = SIDEBAR_ATTRIBUTE;

const listeners = new Set<() => void>();
/** Used only when storage is blocked (private mode): the choice then lasts until reload. */
let memory: boolean | null = null;

function read(): boolean {
  if (memory !== null) return memory;
  try {
    return localStorage.getItem(STORAGE_KEY) === "collapsed";
  } catch {
    return false;
  }
}

/** Mirror the stored choice onto <html>. Also covers client-side arrivals, where the inline script does not run. */
export function applySidebarAttribute(): void {
  if (read()) document.documentElement.setAttribute(ATTRIBUTE, "collapsed");
  else document.documentElement.removeAttribute(ATTRIBUTE);
}

export function setSidebarCollapsed(collapsed: boolean): void {
  try {
    if (collapsed) localStorage.setItem(STORAGE_KEY, "collapsed");
    else localStorage.removeItem(STORAGE_KEY);
    memory = null;
  } catch {
    memory = collapsed;
  }
  applySidebarAttribute();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changed it.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    applySidebarAttribute();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Whether the desktop sidebar is collapsed to icons. False on the server. */
export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
