import { useSyncExternalStore } from "react";

const MS_PER_MINUTE = 60_000;

function subscribe(onChange: () => void): () => void {
  const id = window.setInterval(onChange, 15_000);
  return () => window.clearInterval(id);
}

function getSnapshot(): number {
  return Math.floor(Date.now() / MS_PER_MINUTE);
}

function getServerSnapshot(): null {
  return null;
}

/**
 * The current time, rounded down to the minute, as a Date. Returns `null` on the
 * server and during hydration so server and client markup always match; it
 * updates about once a minute afterwards.
 */
export function useMinuteClock(): Date | null {
  const minute = useSyncExternalStore<number | null>(subscribe, getSnapshot, getServerSnapshot);
  return minute === null ? null : new Date(minute * MS_PER_MINUTE);
}
