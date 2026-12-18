/**
 * Pure mappers from Stripe objects (typed structurally, so `Stripe.Invoice`,
 * `Stripe.PaymentMethod` and `Stripe.Subscription` are assignable) to plain,
 * serialisable view models for the billing UI.
 */
import { formatDate, formatMoney, safeExternalUrl, toDate } from "./format";

export type Tone = "success" | "warning" | "danger" | "neutral";

/* ----------------------------- Subscription ----------------------------- */

export type SubscriptionDetailLike = {
  id: string;
  status: string;
  cancel_at_period_end?: boolean | null;
  cancel_at?: number | null;
  trial_end?: number | null;
  /** Set when a card is on the subscription (a card-free trial has none). */
  default_payment_method?: unknown;
  items?: {
    data: Array<{
      current_period_end?: number | null;
      price?: {
        unit_amount?: number | null;
        currency?: string | null;
        recurring?: { interval?: string | null } | null;
      } | null;
    }>;
  };
};

export type StatusInfo = {
  label: string;
  tone: Tone;
  /** One-line explanation shown under the plan name. */
  detail: string;
};

/**
 * Human status for a subscription. `periodEndIso` is the current period end
 * (renewal or final access date).
 */
export function describeSubscriptionStatus(input: {
  status: string;
  cancelAtPeriodEnd?: boolean | null;
  /** ISO date the subscription ends, when scheduled. */
  cancelAtIso?: string | null;
  periodEndIso?: string | null;
  /** Whether a card is on file. Only matters for trials: without one, Pro ends with the trial. */
  hasPaymentMethod?: boolean | null;
}): StatusInfo {
  const { status, cancelAtPeriodEnd, cancelAtIso, periodEndIso, hasPaymentMethod } = input;
  const endsOn = cancelAtIso ?? periodEndIso ?? null;

  if ((status === "active" || status === "trialing") && (cancelAtPeriodEnd || cancelAtIso)) {
    const date = formatDate(endsOn);
    return {
      label: endsOn ? `Cancels on ${date}` : "Cancels at period end",
      tone: "warning",
      detail: endsOn
        ? `You keep Pro until ${date}. It won't renew after that.`
        : "You keep Pro until the end of the paid period. It won't renew.",
    };
  }

  switch (status) {
    case "active":
      return {
        label: "Active",
        tone: "success",
        detail: periodEndIso ? `Renews on ${formatDate(periodEndIso)}.` : "Your subscription is active.",
      };
    case "trialing":
      return {
        label: "Trial",
        tone: "success",
        detail: trialDetail(periodEndIso, hasPaymentMethod),
      };
    case "past_due":
      return {
        label: "Past due",
        tone: "danger",
        detail: "Your last payment didn't go through. Update your card to keep Pro.",
      };
    case "unpaid":
      return { label: "Unpaid", tone: "danger", detail: "Payment failed. Update your card to restore Pro." };
    case "canceled":
      return { label: "Canceled", tone: "neutral", detail: "This subscription has ended." };
    case "incomplete":
    case "incomplete_expired":
      return { label: "Incomplete", tone: "warning", detail: "The first payment wasn't completed." };
    case "paused":
      return { label: "Paused", tone: "neutral", detail: "This subscription is paused." };
    default:
      return { label: "Unknown", tone: "neutral", detail: "" };
  }
}

/** The one line under the plan name while trialing: say what happens on the end date. */
export function trialDetail(trialEndIso: string | null | undefined, hasPaymentMethod: boolean | null | undefined): string {
  if (!trialEndIso) return hasPaymentMethod === false ? "You're on a free trial. Add a card to keep Pro." : "You're on a free trial.";
  const date = formatDate(trialEndIso);
  if (hasPaymentMethod === false) return `Trial ends on ${date}; add a card to keep Pro.`;
  if (hasPaymentMethod === true) return `Trial ends on ${date}; your card is then charged and Pro continues.`;
  return `Your trial ends on ${date}.`;
}

export type BillingInterval = "month" | "year";

export type SubscriptionView = {
  id: string;
  status: string;
  statusInfo: StatusInfo;
  interval: BillingInterval | null;
  /** Recurring price in minor units, when known. */
  amountMinor: number | null;
  currency: string | null;
  amountLabel: string | null;
  /** ISO timestamp of the current period end (renewal date). */
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** True while on a trial. */
  trialing: boolean;
  /** True on a trial with no card on file, so Pro ends with the trial unless one is added. */
  needsCard: boolean;
};

function intervalOf(value: string | null | undefined): BillingInterval | null {
  return value === "month" || value === "year" ? value : null;
}

export function toSubscriptionView(subscription: SubscriptionDetailLike): SubscriptionView {
  const items = subscription.items?.data ?? [];
  const ends = items
    .map((item) => item.current_period_end)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const itemPeriodEnd = ends.length > 0 ? new Date(Math.max(...ends) * 1000).toISOString() : null;
  const trialing = subscription.status === "trialing";
  // During a trial the date that matters is the trial's end.
  const currentPeriodEnd = (trialing ? toDate(subscription.trial_end ?? null, "s")?.toISOString() : null) ?? itemPeriodEnd;
  const hasPaymentMethod = Boolean(subscription.default_payment_method);

  const price = items[0]?.price ?? null;
  const amountMinor = typeof price?.unit_amount === "number" ? price.unit_amount : null;
  const currency = price?.currency ?? null;
  const cancelAtIso = toDate(subscription.cancel_at ?? null, "s")?.toISOString() ?? null;
  const cancelAtPeriodEnd = Boolean(subscription.cancel_at_period_end || cancelAtIso);

  return {
    id: subscription.id,
    status: subscription.status,
    statusInfo: describeSubscriptionStatus({
      status: subscription.status,
      cancelAtPeriodEnd,
      cancelAtIso,
      periodEndIso: currentPeriodEnd,
      hasPaymentMethod,
    }),
    interval: intervalOf(price?.recurring?.interval),
    amountMinor,
    currency,
    amountLabel: amountMinor !== null && currency ? formatMoney(amountMinor, currency) : null,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    trialing,
    needsCard: trialing && !hasPaymentMethod,
  };
}

/* ----------------------------- Payment method ----------------------------- */

export type PaymentMethodLike = {
  type?: string;
  card?: {
    brand: string;
    last4: string;
    exp_month: number;
    exp_year: number;
    display_brand?: string | null;
  } | null;
};

export type PaymentMethodView = {
  brand: string;
  brandLabel: string;
  last4: string;
  expMonth: number;
  expYear: number;
  /** "04 / 2028" */
  expiry: string;
  expired: boolean;
};

const BRAND_LABELS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  american_express: "American Express",
  discover: "Discover",
  diners: "Diners Club",
  diners_club: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
  union_pay: "UnionPay",
  cartes_bancaires: "Cartes Bancaires",
  link: "Link",
};

export function cardBrandLabel(brand: string | null | undefined): string {
  if (!brand) return "Card";
  const key = brand.toLowerCase();
  if (BRAND_LABELS[key]) return BRAND_LABELS[key];
  if (key === "unknown" || key === "other") return "Card";
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
}

/** Null for anything that is not a card (the UI shows its empty state). */
export function toPaymentMethodView(
  method: PaymentMethodLike | null | undefined,
  now: Date = new Date(),
): PaymentMethodView | null {
  const card = method?.card;
  if (!card) return null;
  const brand = (card.display_brand ?? card.brand ?? "").toLowerCase();
  // A card is valid through the last day of its expiry month.
  const expired = new Date(Date.UTC(card.exp_year, card.exp_month, 1)).getTime() <= now.getTime();
  return {
    brand,
    brandLabel: cardBrandLabel(brand),
    last4: card.last4,
    expMonth: card.exp_month,
    expYear: card.exp_year,
    expiry: `${String(card.exp_month).padStart(2, "0")} / ${card.exp_year}`,
    expired,
  };
}

/* -------------------------------- Invoices -------------------------------- */

export type InvoiceLike = {
  id?: string | null;
  number?: string | null;
  /** Unix seconds. */
  created: number;
  currency: string;
  total: number;
  status?: string | null;
  description?: string | null;
  hosted_invoice_url?: string | null;
  invoice_pdf?: string | null;
  lines?: { data: Array<{ description?: string | null }> };
};

export type InvoiceView = {
  id: string;
  number: string | null;
  /** ISO timestamp. */
  date: string;
  dateLabel: string;
  description: string;
  amountMinor: number;
  currency: string;
  amountLabel: string;
  status: string;
  statusLabel: string;
  tone: Tone;
  hostedUrl: string | null;
  pdfUrl: string | null;
};

export function invoiceStatusInfo(status: string | null | undefined): { label: string; tone: Tone } {
  switch (status) {
    case "paid":
      return { label: "Paid", tone: "success" };
    case "open":
      return { label: "Open", tone: "warning" };
    case "draft":
      return { label: "Draft", tone: "neutral" };
    case "void":
      return { label: "Void", tone: "neutral" };
    case "uncollectible":
      return { label: "Uncollectible", tone: "danger" };
    default:
      return { label: "Unknown", tone: "neutral" };
  }
}

export function toInvoiceView(invoice: InvoiceLike): InvoiceView | null {
  if (!invoice.id) return null;
  const status = invoice.status ?? "unknown";
  const info = invoiceStatusInfo(invoice.status);
  const lineDescription = invoice.lines?.data.find((line) => line.description)?.description ?? null;
  return {
    id: invoice.id,
    number: invoice.number ?? null,
    date: new Date(invoice.created * 1000).toISOString(),
    dateLabel: formatDate(invoice.created, { unit: "s" }),
    description: lineDescription ?? invoice.description ?? (invoice.number ? `Invoice ${invoice.number}` : "Subscription"),
    amountMinor: invoice.total,
    currency: invoice.currency,
    amountLabel: formatMoney(invoice.total, invoice.currency),
    status,
    statusLabel: info.label,
    tone: info.tone,
    hostedUrl: safeExternalUrl(invoice.hosted_invoice_url),
    pdfUrl: safeExternalUrl(invoice.invoice_pdf),
  };
}

/* -------------------------------- Receipt -------------------------------- */

export type ReceiptView = {
  planName: string;
  interval: BillingInterval | null;
  amountMinor: number | null;
  currency: string | null;
  amountLabel: string | null;
  /** ISO timestamp of the next renewal. */
  nextBilling: string | null;
  invoiceUrl: string | null;
  invoiceNumber: string | null;
  /** True when checkout started a free trial (nothing was charged). */
  trialing: boolean;
  needsCard: boolean;
};

export type CheckoutSessionLike = {
  amount_total?: number | null;
  currency?: string | null;
  invoice?: string | { hosted_invoice_url?: string | null; number?: string | null } | null;
  subscription?: string | SubscriptionDetailLike | null;
};

export function toReceiptView(session: CheckoutSessionLike, planName: string): ReceiptView {
  const subscription = typeof session.subscription === "object" && session.subscription ? toSubscriptionView(session.subscription) : null;
  const invoice = typeof session.invoice === "object" && session.invoice ? session.invoice : null;
  const currency = session.currency ?? subscription?.currency ?? null;
  const amountMinor = typeof session.amount_total === "number" ? session.amount_total : subscription?.amountMinor ?? null;
  return {
    planName,
    interval: subscription?.interval ?? null,
    amountMinor,
    currency,
    amountLabel: amountMinor !== null && currency ? formatMoney(amountMinor, currency) : null,
    nextBilling: subscription?.currentPeriodEnd ?? null,
    invoiceUrl: safeExternalUrl(invoice?.hosted_invoice_url),
    invoiceNumber: invoice?.number ?? null,
    trialing: subscription?.trialing ?? false,
    needsCard: subscription?.needsCard ?? false,
  };
}
