/**
 * Pages that are the same for everyone and are served from the CDN cache: no server-side session,
 * no per-visitor content. Who is signed in is worked out in the browser (see `use-account`).
 */
const PUBLIC_PAGES = ["/", "/pricing", "/help", "/privacy", "/terms", "/health-check"];

/** Generated files for crawlers and link previews: the same for everyone, so they never need a session either. */
const PUBLIC_FILES = ["/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/opengraph-image", "/twitter-image", "/apple-icon"];

export function isPublicPage(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PUBLIC_PAGES.includes(path) || PUBLIC_FILES.includes(path);
}
