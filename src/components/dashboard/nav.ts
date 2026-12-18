export type AppNavItem = {
  readonly label: string;
  readonly href: string;
  readonly icon: string;
  /** Sidebar section label ("Workspace", "Account"). Items without one are listed first, unlabelled. */
  readonly group?: string;
};

/** Where spreadsheets live. A single extra path segment below it is one spreadsheet. */
export const DATA_HREF = "/dashboard/data";

function trimSlash(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

/**
 * Whether a nav item is the current page. The Overview item (`/dashboard`)
 * is active only on exactly that path; others also match their sub-routes.
 */
export function isActivePath(pathname: string, href: string): boolean {
  const path = trimSlash(pathname);
  const target = trimSlash(href);
  if (target === "/dashboard") return path === target;
  return path === target || path.startsWith(`${target}/`);
}

/** The nav item for the current pathname (most specific match), if any. */
export function findActiveItem<T extends AppNavItem>(pathname: string, items: readonly T[]): T | undefined {
  let best: T | undefined;
  for (const item of items) {
    if (!isActivePath(pathname, item.href)) continue;
    if (!best || item.href.length > best.href.length) best = item;
  }
  return best;
}

export type NavGroup<T extends AppNavItem> = { label: string | null; items: T[] };

/** Items split into labelled sections, in the order each section first appears. */
export function groupNavItems<T extends AppNavItem>(items: readonly T[]): NavGroup<T>[] {
  const groups: NavGroup<T>[] = [];
  for (const item of items) {
    const label = item.group ?? null;
    const existing = groups.find((g) => g.label === label);
    if (existing) existing.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

/** The slug in `/dashboard/data/<slug>`, or null on any other path. */
export function datasetSlugFromPath(pathname: string): string | null {
  const path = trimSlash(pathname);
  if (!path.startsWith(`${DATA_HREF}/`)) return null;
  const rest = path.slice(DATA_HREF.length + 1);
  if (!rest || rest.includes("/")) return null;
  try {
    return decodeURIComponent(rest);
  } catch {
    return rest;
  }
}

export type Crumb = { label: string; href?: string };

/**
 * Header breadcrumb for a path. Top-level pages show their nav label; a
 * spreadsheet shows "My data / <its name>" (`datasetName` once it is known).
 */
export function buildCrumbs<T extends AppNavItem>(
  pathname: string,
  items: readonly T[],
  datasetName?: string | null,
): Crumb[] {
  if (datasetSlugFromPath(pathname)) {
    const parent = items.find((item) => item.href === DATA_HREF);
    return [
      { label: parent?.label ?? "My data", href: DATA_HREF },
      { label: datasetName?.trim() || "Spreadsheet" },
    ];
  }
  return [{ label: findActiveItem(pathname, items)?.label ?? "Dashboard" }];
}
