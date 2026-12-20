/**
 * Shared, dependency-free pieces of signing out. The server route and the browser code both import
 * from here, so the redirect, the "you were signed out" notice and the data wiped from the browser
 * are defined once.
 */

/** Added to the home page address after signing out, so the page can say so. */
export const SIGNED_OUT_PARAM = "signed_out";

/** Where the browser lands after signing out. */
export function signedOutRedirect(requestUrl: string): URL {
  const url = new URL("/", requestUrl);
  url.searchParams.set(SIGNED_OUT_PARAM, "1");
  return url;
}

/** Name of the channel other tabs listen on to learn that this browser signed out. */
export const SIGN_OUT_CHANNEL = "sheetpilot:auth";

/** Set in a tab that just signed out, so Back-button restores of its old pages can be turned away. */
export const SIGNED_OUT_MARK = "sheetpilot:signed-out";

/**
 * Keys of per-person data kept in sessionStorage: the assistant's open conversations, which can hold
 * rows from someone's spreadsheets, and which conversation was open. On a shared computer the next
 * person must not be able to read them, so they are removed on sign out.
 */
export const PRIVATE_SESSION_PREFIXES: readonly string[] = ["copilot:"];

type KeyedStorage = Pick<Storage, "length" | "key" | "removeItem">;

/** Remove the private keys. Returns how many were removed. Never throws (storage can be blocked). */
export function clearPrivateSessionData(storage: KeyedStorage): number {
  try {
    const doomed: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && PRIVATE_SESSION_PREFIXES.some((prefix) => key.startsWith(prefix))) doomed.push(key);
    }
    // Collected first: removing while counting would skip keys.
    for (const key of doomed) storage.removeItem(key);
    return doomed.length;
  } catch {
    return 0;
  }
}

/** Where a tab goes when it learns another tab signed out: back to sign in, then back to this page. */
export function signInAgainHref(pathname: string, search = ""): string {
  const here = `${pathname}${search}`;
  const safe = here.startsWith("/") && !here.startsWith("//") && here.length <= 500 && !/[\u0000-\u001f\u007f\\]/.test(here);
  return safe && pathname.startsWith("/dashboard") ? `/login?next=${encodeURIComponent(here)}` : "/login";
}
