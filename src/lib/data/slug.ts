/**
 * Readable URL names for datasets ("Customers & invoices" -> "customers-invoices").
 * A slug is unique per owner, so the same name can be used by different people.
 */

const MAX_SLUG_LENGTH = 60;
const FALLBACK = "spreadsheet";
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a stored slug looks like. Anything else in a URL is rejected before it reaches the database. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** True for text that could be a dataset's slug (not an id, not an arbitrary string). */
export function isSlug(value: string): boolean {
  return value.length >= 1 && value.length <= 80 && SLUG_PATTERN.test(value) && !UUID_SHAPE.test(value);
}

/** A URL-safe name: lower-case letters and digits separated by single hyphens. Never empty. */
export function slugify(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // accents: "café" -> "cafe"
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
  const slug = cleaned || FALLBACK;
  // A name that looks like an id would be mistaken for one in the URL.
  return UUID_SHAPE.test(slug) ? `${slug}-sheet` : slug;
}

/** `base` if free, otherwise `base-2`, `base-3`, ... (the first one not in `taken`). */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** The address of a dataset's page. Accepts an id too, which the page redirects to the readable address. */
export function datasetPath(slugOrId: string): string {
  return `/dashboard/data/${slugOrId}`;
}
