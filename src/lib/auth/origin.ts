/**
 * CSRF guard for cookie-authenticated JSON endpoints: when the browser sends
 * an Origin header it must match the Host the request was addressed to.
 * Requests without an Origin header (non-browser clients) are allowed, as
 * they cannot carry a victim's cookies cross-site.
 */
export function isSameOrigin(headers: { get(name: string): string | null }): boolean {
  const origin = headers.get("origin");
  if (!origin) return true;
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
