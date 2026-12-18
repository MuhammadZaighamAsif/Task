import "server-only";

import type Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { getStripe } from "./stripe";
import {
  toInvoiceView,
  toPaymentMethodView,
  toSubscriptionView,
  type InvoiceView,
  type PaymentMethodView,
  type SubscriptionView,
} from "./view-models";

/** Plain, serialisable snapshot of a customer's billing state, safe to pass to Client Components. */
export type BillingOverview = {
  /** False when Stripe isn't configured or the user has no customer id. */
  available: boolean;
  subscription: SubscriptionView | null;
  paymentMethod: PaymentMethodView | null;
  invoices: InvoiceView[];
  /** True when at least one Stripe read failed, so the UI can say so instead of showing a false "empty". */
  partial: boolean;
};

export const EMPTY_BILLING_OVERVIEW: BillingOverview = {
  available: false,
  subscription: null,
  paymentMethod: null,
  invoices: [],
  partial: false,
};

export const INVOICE_LIMIT = 12;

/** The Stripe ids stored on the viewer's profile (read through RLS, so only their own row). */
export async function getBillingAccountIds(
  userId: string,
): Promise<{ customerId: string | null; subscriptionId: string | null }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("stripe_customer_id, stripe_subscription_id")
    .eq("id", userId)
    .maybeSingle<{ stripe_customer_id: string | null; stripe_subscription_id: string | null }>();
  return { customerId: data?.stripe_customer_id ?? null, subscriptionId: data?.stripe_subscription_id ?? null };
}

function logFailure(what: string, error: unknown) {
  console.error(`[billing] ${what} failed`, error instanceof Error ? error.message : "unknown error");
}

async function loadSubscription(stripe: Stripe, subscriptionId: string | null | undefined) {
  if (!subscriptionId) return null;
  return stripe.subscriptions.retrieve(subscriptionId, { expand: ["default_payment_method"] });
}

/** Default card: subscription first, then the customer's invoice default, then any saved card. */
async function loadPaymentMethod(
  stripe: Stripe,
  customerId: string,
  subscription: Stripe.Subscription | null,
): Promise<PaymentMethodView | null> {
  const fromSubscription = subscription?.default_payment_method;
  if (fromSubscription && typeof fromSubscription === "object") {
    const view = toPaymentMethodView(fromSubscription);
    if (view) return view;
  }

  const customer = await stripe.customers.retrieve(customerId, {
    expand: ["invoice_settings.default_payment_method"],
  });
  if (!customer.deleted) {
    const fromCustomer = customer.invoice_settings?.default_payment_method;
    if (fromCustomer && typeof fromCustomer === "object") {
      const view = toPaymentMethodView(fromCustomer);
      if (view) return view;
    }
  }

  const list = await stripe.paymentMethods.list({ customer: customerId, type: "card", limit: 1 });
  return toPaymentMethodView(list.data[0]);
}

async function loadInvoices(stripe: Stripe, customerId: string): Promise<InvoiceView[]> {
  const list = await stripe.invoices.list({ customer: customerId, limit: INVOICE_LIMIT });
  return list.data
    .filter((invoice) => invoice.status !== "draft")
    .map(toInvoiceView)
    .filter((view): view is InvoiceView => view !== null);
}

/**
 * Everything the billing page shows, read from Stripe on the server. Never
 * throws: with Stripe unconfigured or no customer id it returns an empty
 * overview, and individual read failures degrade to `partial: true`.
 */
export async function getBillingOverview(
  customerId: string | null | undefined,
  subscriptionId?: string | null,
): Promise<BillingOverview> {
  const stripe = getStripe();
  if (!stripe || !customerId) return EMPTY_BILLING_OVERVIEW;

  let partial = false;
  let rawSubscription: Stripe.Subscription | null = null;
  try {
    rawSubscription = await loadSubscription(stripe, subscriptionId);
  } catch (error) {
    partial = true;
    logFailure("subscription read", error);
  }

  const [paymentMethod, invoices] = await Promise.all([
    loadPaymentMethod(stripe, customerId, rawSubscription).catch((error: unknown) => {
      partial = true;
      logFailure("payment method read", error);
      return null;
    }),
    loadInvoices(stripe, customerId).catch((error: unknown) => {
      partial = true;
      logFailure("invoice read", error);
      return [] as InvoiceView[];
    }),
  ]);

  return {
    available: true,
    subscription: rawSubscription ? toSubscriptionView(rawSubscription) : null,
    paymentMethod,
    invoices,
    partial,
  };
}
