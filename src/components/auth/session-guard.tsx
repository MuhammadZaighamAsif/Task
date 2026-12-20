"use client";

import { useEffect } from "react";
import { SIGNED_OUT_MARK, SIGN_OUT_CHANNEL, signInAgainHref } from "@/lib/auth/sign-out";
import { TAB_ID } from "./sign-out";

/**
 * Keeps the signed-in app from lingering after the person signed out:
 * - another tab signed out: this one goes to the sign-in page (and returns here afterwards);
 * - this tab signed out and the Back button restored an old page from memory: it is turned away
 *   instead of showing someone's spreadsheets to the next person at the computer.
 * Renders nothing.
 */
export function SessionGuard() {
  useEffect(() => {
    // A fresh load of the app means someone is signed in: forget an earlier sign-out in this tab.
    try {
      window.sessionStorage.removeItem(SIGNED_OUT_MARK);
    } catch {
      // ignore
    }

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(SIGN_OUT_CHANNEL);
      channel.onmessage = (event: MessageEvent<unknown>) => {
        const data = event.data as { type?: string; from?: string } | null;
        if (data?.type !== "signed-out" || data.from === TAB_ID) return;
        window.location.replace(signInAgainHref(window.location.pathname, window.location.search));
      };
    } catch {
      // No BroadcastChannel: the other tab's next request finds out.
    }

    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      try {
        if (window.sessionStorage.getItem(SIGNED_OUT_MARK)) window.location.replace("/login");
      } catch {
        // ignore
      }
    }
    window.addEventListener("pageshow", onPageShow);

    return () => {
      channel?.close();
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  return null;
}
