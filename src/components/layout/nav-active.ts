/**
 * Whether a navigation link points at the page the visitor is on. Links with a
 * hash (`/#features`) are in-page jumps, so they are never "current".
 */
export function isActiveHref(pathname: string | null, href: string): boolean {
  if (!pathname || href.includes("#")) return false;
  const path = href.split("?")[0];
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}
