"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Lock, Rows3, Sparkles, Table2, Wrench, Zap, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { siteConfig } from "@/config/site";
import { TRIAL_DAYS } from "@/lib/billing/checkout-params";
import { formatMajorMoney } from "@/lib/billing/format";
import { PRICING, USAGE_LABELS, type LimitReachedBody } from "@/lib/plans";
import { cn } from "@/lib/utils";
import {
  currentReturnTo,
  fetchTrialEligibility,
  signupUrlForUpgrade,
  startCheckout,
  type CheckoutInterval,
} from "./checkout-client";

type Reason = LimitReachedBody["limit"];

/** Which Pro feature was tapped, so a `pro_feature` prompt can say what it unlocks. */
export type ProFeature = "fix_all";

type ReasonCopy = { icon: LucideIcon; title: string; body: string };

/** Copy for a reason. Usage reasons are built from `USAGE_LABELS` so they follow the product's wording. */
function copyFor(reason: Reason, feature?: ProFeature): ReasonCopy {
  if (reason === "pro_feature" && feature === "fix_all") {
    return {
      icon: Wrench,
      title: "Fix every issue in one step",
      body: `Pro applies all of the health check's fixes after a single review. You see each fix and how many rows it touches first, and every fix can be undone from History.`,
    };
  }
  if (reason === "pro_feature") {
    return {
      icon: Lock,
      title: "This is a Pro feature",
      body: `Upgrade to ${siteConfig.name} Pro to unlock it, along with higher daily limits and priority support.`,
    };
  }
  if (reason === "datasets") {
    return {
      icon: Table2,
      title: "Your free spreadsheet is in use",
      body: `The Free plan includes one spreadsheet. Upgrade to ${siteConfig.name} Pro to keep up to 100 spreadsheets, or delete one to make room.`,
    };
  }
  if (reason === "rows") {
    return {
      icon: Rows3,
      title: "This spreadsheet is bigger than your plan allows",
      body: `The Free plan supports spreadsheets of up to 500 rows. Upgrade to Pro for up to 20,000 rows each, or upload a smaller file.`,
    };
  }
  const label = USAGE_LABELS[reason].toLowerCase();
  return {
    icon: Zap,
    title: `You've used today's free ${USAGE_LABELS[reason]}`,
    body: `Your free ${label} reset every day. Upgrade to Pro for much higher limits and keep going now.`,
  };
}

const SMALL_SCREEN_QUERY = "(max-width: 639px)";

function subscribeToSmallScreen(onChange: () => void) {
  const query = window.matchMedia(SMALL_SCREEN_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useIsSmallScreen(): boolean {
  return useSyncExternalStore(
    subscribeToSmallScreen,
    () => window.matchMedia(SMALL_SCREEN_QUERY).matches,
    () => false,
  );
}

type TextComponent = React.ComponentType<{ className?: string; children?: React.ReactNode }>;

const monthlyLabel = `${formatMajorMoney(PRICING.monthly.amount)} / month`;
const yearlyLabel = `${formatMajorMoney(PRICING.yearly.amount)} / year`;

function IntervalToggle({
  value,
  onChange,
  disabled,
}: {
  value: CheckoutInterval;
  onChange: (value: CheckoutInterval) => void;
  disabled: boolean;
}) {
  const options: { value: CheckoutInterval; price: string; hint: string; highlight?: boolean }[] = [
    { value: "month", price: monthlyLabel, hint: "Cancel anytime" },
    { value: "year", price: yearlyLabel, hint: PRICING.yearly.note, highlight: true },
  ];
  return (
    <div role="radiogroup" aria-label="Billing interval" className="grid grid-cols-2 gap-2">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex min-h-14 flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60",
              selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border bg-background hover:bg-muted/60",
            )}
          >
            <span className="text-sm font-medium text-foreground tabular-nums">{option.price}</span>
            <span className={cn("text-xs", option.highlight ? "font-medium text-primary" : "text-muted-foreground")}>
              {option.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function PromptContent({
  reason,
  feature,
  returnTo,
  onClose,
  Title,
  Description,
}: {
  reason: Reason;
  feature?: ProFeature;
  returnTo?: string;
  onClose: () => void;
  Title: TextComponent;
  Description: TextComponent;
}) {
  const router = useRouter();
  const [interval, setBillingInterval] = useState<CheckoutInterval>("year");
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [trialEligible, setTrialEligible] = useState(false);
  const copy = copyFor(reason, feature);
  const Icon = copy.icon;

  // Plain upgrade copy until we know the server would offer a trial.
  useEffect(() => {
    let active = true;
    void fetchTrialEligibility().then((eligible) => {
      if (active) setTrialEligible(eligible);
    });
    return () => {
      active = false;
    };
  }, []);

  // Returning from Stripe with the back button restores this page from cache.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function upgrade() {
    setLoading(true);
    setUnavailable(false);
    const target = returnTo ?? currentReturnTo();
    const outcome = await startCheckout(interval, target);

    switch (outcome.status) {
      case "redirecting":
        return; // Leaving for Stripe: keep the loading state.
      case "account_required":
        toast("Create a free account first", {
          description: "Pro is tied to your account so it follows you across devices.",
        });
        router.push(signupUrlForUpgrade(target));
        return;
      case "already_pro":
        toast.success("You're already on Pro");
        setLoading(false);
        onClose();
        router.refresh();
        return;
      case "unavailable":
        setUnavailable(true);
        break;
      case "error":
        toast.error(outcome.message);
        break;
    }
    setLoading(false);
  }

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-1">
      <div className="flex flex-col gap-3 pr-8">
        <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
          <Icon className="size-5" aria-hidden />
        </span>
        <Title className="text-lg leading-tight font-semibold tracking-tight text-foreground">{copy.title}</Title>
        <Description className="text-sm leading-relaxed text-muted-foreground">{copy.body}</Description>
      </div>

      <div className="rounded-lg border border-border bg-muted/40 p-3.5">
        <p className="mb-2.5 flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          <Sparkles className="size-3.5 text-primary" aria-hidden />
          {siteConfig.name} {siteConfig.plans.pro.name}
        </p>
        <ul className="flex flex-col gap-2">
          {siteConfig.plans.pro.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2 text-sm text-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              {feature}
            </li>
          ))}
        </ul>
      </div>

      <IntervalToggle value={interval} onChange={setBillingInterval} disabled={loading} />

      {trialEligible && (
        <p className="text-sm text-muted-foreground">
          Try Pro free for {TRIAL_DAYS} days. No card needed. If you don&apos;t add one before the trial ends, your account goes back to Free.
        </p>
      )}

      {unavailable && (
        <p role="alert" className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          Payments are not configured in this environment, so checkout can&apos;t start. Nothing was charged.
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Button size="lg" className="h-10 w-full text-sm" onClick={upgrade} disabled={loading} aria-busy={loading}>
          {loading ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
          {loading ? "Opening secure checkout…" : "Upgrade to Pro"}
        </Button>
        <Button variant="ghost" className="h-10 w-full text-sm" onClick={onClose} disabled={loading}>
          Maybe later
        </Button>
        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
          <Lock className="size-3" aria-hidden />
          {trialEligible ? "No card needed to start" : "Secure payment by Stripe"} &middot; cancel anytime
        </p>
      </div>
    </div>
  );
}

export function UpgradePrompt({
  open,
  onOpenChange,
  reason,
  feature,
  returnTo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reason: LimitReachedBody["limit"];
  feature?: ProFeature;
  returnTo?: string;
}) {
  const small = useIsSmallScreen();
  const close = () => onOpenChange(false);

  if (small) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-2xl">
          <PromptContent
            reason={reason}
            feature={feature}
            returnTo={returnTo}
            onClose={close}
            Title={SheetTitle}
            Description={SheetDescription}
          />
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-md">
        <PromptContent
          reason={reason}
          feature={feature}
          returnTo={returnTo}
          onClose={close}
          Title={DialogTitle}
          Description={DialogDescription}
        />
      </DialogContent>
    </Dialog>
  );
}
