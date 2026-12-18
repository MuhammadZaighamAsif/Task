/**
 * Validate a user-supplied post-login destination. Only same-origin relative
 * paths are allowed, so `?next=` can never be used as an open redirect.
 */
export function safeNextPath(raw: string | string[] | null | undefined, fallback: string | null = null): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || value.length > 500) return fallback;
  // Must be a single-slash relative path: reject "//host", "/\host", schemes and control chars.
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  return value;
}

/** Build `/login` or `/signup` links that keep the `next`, `upgrade`, `plan` and `interval` params. */
export function authHref(
  path: "/login" | "/signup",
  params: { next?: string | null; upgrade?: boolean; plan?: string | null; interval?: string | null },
): string {
  const search = new URLSearchParams();
  if (params.next) search.set("next", params.next);
  if (params.upgrade) search.set("upgrade", "1");
  if (params.plan) search.set("plan", params.plan);
  if (params.plan && params.interval) search.set("interval", params.interval);
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}
