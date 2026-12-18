"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { siteConfig } from "@/config/site";

/**
 * Mount once on any page that can be a checkout `returnTo` target. When the
 * URL carries `?upgraded=1` (added by /billing/return) it shows a short
 * welcome and removes the parameter so a refresh doesn't repeat it.
 */
export function UpgradedToast() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("upgraded") !== "1") return;
    toast.success(`Welcome to ${siteConfig.name} Pro`, {
      description: "Your plan is active and every Pro feature is unlocked.",
    });
    url.searchParams.delete("upgraded");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);
  return null;
}
