"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/**
 * When the URL carries `?upgraded=1` (added by /billing/return), show a short
 * welcome once and strip the parameter so a refresh doesn't repeat it.
 */
export function UpgradedToast() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("upgraded") !== "1") return;
    toast.success("Welcome to Pro", {
      id: "upgraded",
      description: "Your higher limits and Pro features are now active.",
    });
    url.searchParams.delete("upgraded");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);
  return null;
}
