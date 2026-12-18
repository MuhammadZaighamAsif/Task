import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, Clock, ExternalLink, TriangleAlert, XCircle } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { formatDate, intervalAdjective } from "@/lib/billing/format";
import { safeRelativePath } from "@/lib/billing/paths";
import { customerIdOf } from "@/lib/billing/plan-mapping";
import { getStripe, isBillingAvailable } from "@/lib/billing/stripe";
import { applySubscriptionToProfile } from "@/lib/billing/sync";
import { toReceiptView, type ReceiptView } from "@/lib/billing/view-models";
import { getViewer } from "@/lib/entitlements";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Payment",
  robots: { index: false, follow: false },
};

type Outcome =
  | { kind: "upgraded"; receipt: ReceiptView }
  | { kind: "processing" }
  | { kind: "incomplete" }
  | { kind: "mismatch" }
  | { kind: "error" };

type Notice = { icon: typeof Clock; title: string; body: string };

const NOTICES: Record<Exclude<Outcome["kind"], "upgraded">, Notice> = {
  processing: {
    icon: Clock,
    title: "Your payment is still processing",
    body: "Stripe hasn't confirmed it yet. Your plan updates automatically as soon as it does, usually within a minute. You can safely close this page.",
  },
  incomplete: {
    icon: XCircle,
    title: "Checkout wasn't completed",
    body: "No charge was made. You can pick up where you left off whenever you like.",
  },
  mismatch: {
    icon: TriangleAlert,
    title: "We couldn't match that checkout to your account",
    body: `Make sure you're signed in to the account you upgraded from. If you were charged, contact ${siteConfig.supportEmail} and we'll sort it out.`,
  },
  error: {
    icon: TriangleAlert,
    title: "We couldn't confirm your payment just yet",
    body: "If you completed payment, your plan will update on its own shortly. Otherwise, you can try again from the pricing page.",
  },
};

async function confirmCheckout(sessionId: string, userId: string): Promise<Outcome> {
  const stripe = getStripe();
  if (!stripe || !isBillingAvailable()) return { kind: "error" };

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["subscription", "invoice"] });

    // Only the user who started this checkout may apply it.
    if (session.client_reference_id !== userId) return { kind: "mismatch" };
    if (session.status !== "complete") return { kind: "incomplete" };

    const customerId = customerIdOf(session.customer);
    const subscription =
      typeof session.subscription === "string"
        ? await stripe.subscriptions.retrieve(session.subscription)
        : session.subscription;
    if (!customerId || !subscription) return { kind: "processing" };

    const result = await applySubscriptionToProfile(createAdminClient(), {
      userId,
      customerId,
      subscription,
    });
    if (result.plan !== "pro") return { kind: "processing" };

    return {
      kind: "upgraded",
      receipt: toReceiptView({ ...session, subscription }, siteConfig.plans.pro.name),
    };
  } catch (error) {
    console.error("[billing] return confirmation failed", error instanceof Error ? error.message : "unknown error");
    return { kind: "error" };
  }
}

function ReceiptRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground tabular-nums">{children}</dd>
    </div>
  );
}

function Receipt({ receipt, destination }: { receipt: ReceiptView; destination: string }) {
  const showContinue = destination !== "/dashboard" && !destination.startsWith("/dashboard/billing");
  return (
    <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-col items-center gap-4 px-6 pt-10 pb-6 text-center sm:px-8">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/20">
          <Check className="size-7" strokeWidth={2.25} aria-hidden />
        </span>
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-primary">{receipt.trialing ? "Free trial started" : "Payment successful"}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">
            You&apos;re now on {receipt.planName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {receipt.trialing
              ? `Nothing was charged. Pro is yours until ${formatDate(receipt.nextBilling)}${receipt.needsCard ? "; add a card from Billing to keep it." : "."}`
              : "Thanks for upgrading. Your plan is active and ready to use."}
          </p>
        </div>
      </div>

      <dl className="mx-6 divide-y divide-border border-y border-border sm:mx-8">
        <ReceiptRow label="Plan">
          {siteConfig.name} {receipt.planName}
        </ReceiptRow>
        <ReceiptRow label="Billing">{intervalAdjective(receipt.interval)}</ReceiptRow>
        <ReceiptRow label="Amount paid">{receipt.amountLabel ?? "—"}</ReceiptRow>
        <ReceiptRow label="Next billing date">{formatDate(receipt.nextBilling)}</ReceiptRow>
        {receipt.invoiceUrl ? (
          <ReceiptRow label={receipt.invoiceNumber ? `Receipt ${receipt.invoiceNumber}` : "Receipt"}>
            <a
              href={receipt.invoiceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              View receipt <ExternalLink className="size-3.5" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </ReceiptRow>
        ) : null}
      </dl>

      <div className="flex flex-col gap-2 px-6 py-6 sm:px-8">
        <Link href="/dashboard?upgraded=1" className={cn(buttonVariants(), "h-10 w-full text-sm")}>
          Go to dashboard
        </Link>
        <Link href="/dashboard/billing" className={cn(buttonVariants({ variant: "outline" }), "h-10 w-full text-sm")}>
          View billing
        </Link>
        {showContinue ? (
          <Link href={destination} className={cn(buttonVariants({ variant: "ghost" }), "h-10 w-full text-sm")}>
            Continue where you left off
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function NoticeCard({ notice, destination }: { notice: Notice; destination: string }) {
  const Icon = notice.icon;
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border">
        <Icon className="size-6" aria-hidden />
      </span>
      <div className="space-y-1.5">
        <h1 className="text-xl font-semibold tracking-tight text-balance">{notice.title}</h1>
        <p className="text-sm text-pretty text-muted-foreground">{notice.body}</p>
      </div>
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <Link href={destination} className={cn(buttonVariants(), "h-10 flex-1 text-sm")}>
          Continue
        </Link>
        <Link href="/pricing" className={cn(buttonVariants({ variant: "outline" }), "h-10 flex-1 text-sm")}>
          Back to pricing
        </Link>
      </div>
    </div>
  );
}

export default async function BillingReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string; next?: string }>;
}) {
  const { session_id: sessionId, next } = await searchParams;
  const destination = safeRelativePath(next, "/dashboard/billing");

  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) {
    const back = `/billing/return?${new URLSearchParams({ session_id: sessionId ?? "", next: destination })}`;
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }

  const hasSession = typeof sessionId === "string" && sessionId.startsWith("cs_");

  // Nothing to confirm and already Pro (e.g. a bookmarked URL): go to billing.
  if (!hasSession && viewer.plan === "pro") {
    redirect("/dashboard/billing");
  }

  // Applying the subscription is idempotent, so a refresh (or a webhook that got
  // here first) still renders the receipt.
  const outcome: Outcome = hasSession ? await confirmCheckout(sessionId, viewer.user.id) : { kind: "incomplete" };

  return (
    <div className="flex min-h-dvh flex-col bg-muted/30">
      <SiteHeader />
      <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
        {outcome.kind === "upgraded" ? (
          <Receipt receipt={outcome.receipt} destination={destination} />
        ) : (
          <NoticeCard notice={NOTICES[outcome.kind]} destination={destination} />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
