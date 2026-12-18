/**
 * Redirect-target safety. Anything that ends up in a redirect or a Stripe
 * success/cancel URL must be a same-site relative path.
 */

/** True for paths like `/dashboard/billing?x=1`; false for `//host`, `/\host`, absolute URLs and control characters. */
export function isSafeRelativePath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.length === 0 || value.length > 500) return false;
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  if (value.includes("\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  return true;
}

export function safeRelativePath(value: unknown, fallback: string): string {
  return isSafeRelativePath(value) ? value : fallback;
}

/** Add or replace a query parameter on a relative path, keeping any hash. */
export function withQueryParam(path: string, key: string, value: string): string {
  const hashIndex = path.indexOf("#");
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const queryIndex = withoutHash.indexOf("?");
  const base = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  const params = new URLSearchParams(queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : "");
  params.set(key, value);
  return `${base}?${params.toString()}${hash}`;
}
