"use client";

import { SIGNED_OUT_MARK, SIGN_OUT_CHANNEL, clearPrivateSessionData } from "@/lib/auth/sign-out";

/** Tells a tab's own broadcast apart from another tab's (a channel does not echo to its sender, but the guard has its own). */
export const TAB_ID: string =
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);

/**
 * Run when a sign-out form is submitted, just before the browser posts it. It wipes what this person
 * left in the browser (assistant conversations), marks the tab so a Back-button restore of an old page
 * is turned away, and tells the other open tabs. The form itself still does the signing out, on the
 * server, so it works even if this code never runs.
 */
export function prepareSignOut(): void {
  try {
    clearPrivateSessionData(window.sessionStorage);
    window.sessionStorage.setItem(SIGNED_OUT_MARK, "1");
  } catch {
    // Storage can be blocked; the server still signs out.
  }
  try {
    const channel = new BroadcastChannel(SIGN_OUT_CHANNEL);
    channel.postMessage({ type: "signed-out", from: TAB_ID });
    channel.close();
  } catch {
    // Older browsers have no BroadcastChannel; other tabs find out on their next request.
  }
}
