"use client";

import { useEffect, useState } from "react";
import { Loader2, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { openBillingPortal } from "./checkout-client";

/** Opens the Stripe Billing Portal (change card, switch plan, cancel). */
export function ManageBillingButton({
  variant = "outline",
  className,
  children = "Update card or cancel",
}: {
  variant?: "default" | "outline" | "secondary" | "ghost";
  className?: string;
  children?: React.ReactNode;
}) {
  const [loading, setLoading] = useState(false);

  // Coming back via the browser's back button restores this page from cache.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function onClick() {
    setLoading(true);
    const outcome = await openBillingPortal();
    if (outcome.status === "redirecting") return;
    setLoading(false);
    toast.error(
      outcome.status === "unavailable"
        ? "Payments are not configured in this environment."
        : outcome.message,
    );
  }

  return (
    <Button variant={variant} className={className} onClick={onClick} disabled={loading} aria-busy={loading}>
      {loading ? <Loader2 className="animate-spin" aria-hidden /> : <CreditCard aria-hidden />}
      {children}
    </Button>
  );
}
