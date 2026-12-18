import { datasetSlugFromPath } from "./nav";

export type UsageMeter = {
  /** 0 to 100, for the bar width. */
  percent: number;
  level: "ok" | "warn" | "full";
  remaining: number;
};

/** What the sidebar's "AI messages today" meter shows for `used` of `max`. */
export function usageMeter(used: number, max: number): UsageMeter {
  const safeUsed = Math.max(0, used);
  const percent = max > 0 ? Math.min(100, Math.round((safeUsed / max) * 100)) : 0;
  const level = max > 0 && safeUsed >= max ? "full" : percent >= 80 ? "warn" : "ok";
  return { percent, level, remaining: Math.max(0, max - safeUsed) };
}

/** How many spreadsheets the sidebar lists. */
export const RECENT_LIMIT = 5;

export type RecentDataset = { id: string; slug: string; name: string };

/**
 * The sidebar list comes from the layout, which does not re-render when you
 * navigate. This says whether it is out of date for the page you are on: the
 * open spreadsheet is missing from it (just created, or renamed to a new
 * address) or the name it published differs. Returns a key naming that
 * situation (so it is refreshed once, not in a loop), or null when fresh.
 */
export function recentStaleKey(
  pathname: string,
  recent: readonly Pick<RecentDataset, "slug" | "name">[],
  openName: string | null,
): string | null {
  const slug = datasetSlugFromPath(pathname);
  if (!slug) return null;
  const entry = recent.find((item) => item.slug === slug);
  if (!entry) return `${slug}\u0000missing`;
  const name = openName?.trim();
  if (name && name !== entry.name) return `${slug}\u0000renamed:${name}`;
  return null;
}

/** The slug a stale key was built for. */
export function staleKeySlug(key: string): string {
  return key.split("\u0000")[0] ?? key;
}
