/**
 * Pages that are the same for everyone and are served from the CDN cache: no server-side session,
 * no per-visitor content. Who is signed in is worked out in the browser (see `use-account`).
 */
const PUBLIC_PAGES = ["/", "/pricing", "/help", "/privacy", "/terms", "/health-check"];

export function isPublicPage(pathname: string): boolean {
  return PUBLIC_PAGES.includes(pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);
}
