"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { startCheckout, type CheckoutInterval } from "@/components/paywall/checkout-client";

/**
 * The primary action on /checkout: creates the Stripe Checkout Session on the
 * server and sends the browser to Stripe's hosted payment page.
 */
export function ContinueToPayment({
  interval,
  returnTo = "/dashboard/billing",
  disabled = false,
}: {
  interval: CheckoutInterval;
  returnTo?: string;
  /** True when Stripe isn't configured: the button stays visible but inert. */
  disabled?: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Coming back via the browser's back button restores this page from cache.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function onClick() {
    setProblem(null);
    setLoading(true);
    const outcome = await startCheckout(interval, returnTo);
    switch (outcome.status) {
      case "redirecting":
        return; // Leaving for Stripe: keep the loading state.
      case "account_required":
        router.push(`/login?next=${encodeURIComponent(`/checkout?plan=pro&interval=${interval}`)}`);
        return;
      case "already_pro":
        toast.success("You're already on Pro");
        router.push("/dashboard/billing");
        return;
      case "unavailable":
        setProblem("Payments are not configured in this environment, so nothing can be purchased here.");
        break;
      case "error":
        setProblem(outcome.message);
        break;
    }
    setLoading(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <Button
        size="lg"
        className="h-11 w-full text-sm"
        onClick={onClick}
        disabled={disabled || loading}
        aria-busy={loading}
      >
        {loading ? <Loader2 className="animate-spin" aria-hidden /> : <Lock aria-hidden />}
        {loading ? "Opening secure payment…" : "Continue to secure payment"}
      </Button>
      {problem ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
