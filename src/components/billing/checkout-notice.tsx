"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/**
 * Mount on pages that can be a checkout cancel target. Stripe's cancel_url
 * carries `?checkout=cancelled`; this shows a calm confirmation once and
 * removes the parameter so a refresh doesn't repeat it.
 */
export function CheckoutNotice() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("checkout") !== "cancelled") return;
    toast("Checkout cancelled", { description: "No charge was made. You can upgrade whenever you're ready." });
    url.searchParams.delete("checkout");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);
  return null;
}
