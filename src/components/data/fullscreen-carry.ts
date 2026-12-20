/**
 * Moving to another tab of a workbook opens a different sheet page, which would drop the reader out of full
 * screen. The tab link leaves a short-lived note, and the next sheet page reads it and starts in full screen too.
 * It expires after a few seconds so a click that never finished navigating cannot make a later visit full screen.
 */
const KEY = "sheetpilot:carry-fullscreen";
const MAX_AGE_MS = 10_000;

/** True while the sheet on screen is in full screen (the sheet page marks the document while it is). */
export function inFullscreen(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.sheetFullscreen !== undefined;
}

export function carryFullscreen(): void {
  try {
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Private mode: the next sheet simply opens normally.
  }
}

/** Whether the sheet page being opened should start in full screen. Safe on the server (false). */
export function carriedFullscreen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const at = Number(window.sessionStorage.getItem(KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < MAX_AGE_MS;
  } catch {
    return false;
  }
}

export function clearCarriedFullscreen(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
