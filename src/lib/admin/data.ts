import "server-only";

import { cache } from "react";
import type Stripe from "stripe";
import { requireAdmin } from "@/lib/admin/auth";
import {
  type AuthUserRow,
  type DatasetRowInfo,
  type ProfileRow,
  type Snapshot,
  type SubscriptionLike,
  type UsageRow,
} from "@/lib/admin/metrics";
import { getStripe } from "@/lib/billing/stripe";
import { isConfigured, serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Everything the admin area reads. Every loader starts with `requireAdmin()`, so a page that forgot
 * the check still cannot get data out of here. Only account details and counts are read: never the
 * rows of anyone's spreadsheet or the text of any chat.
 */

const PAGE = 1000;
/** Safety cap per list. Past it the figures are lower bounds and the pages say so. */
const MAX_ITEMS = 20_000;
const USAGE_DAYS = 31;

export type AdminSetup = {
  /** Needed for every user figure. */
  supabase: boolean;
  stripe: boolean;
  /** The Stripe key is a test-mode key (sk_test_...). */
  stripeTestMode: boolean;
};

export function getAdminSetup(): AdminSetup {
  const key = serverEnv.stripeSecretKey() ?? "";
  return { supabase: isConfigured.serviceRole(), stripe: key !== "", stripeTestMode: key.startsWith("sk_test_") || key.startsWith("rk_test_") };
}

/** Read every row of a query, a page at a time, up to the cap. */
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  for (let from = 0; from < MAX_ITEMS; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

async function listAuthUsers(admin: ReturnType<typeof createAdminClient>): Promise<{ users: AuthUserRow[]; truncated: boolean }> {
  const users: AuthUserRow[] = [];
  const maxPages = MAX_ITEMS / PAGE;
  for (let page = 1; page <= maxPages; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(error.message);
    for (const u of data.users) {
      users.push({
        id: u.id,
        email: u.email ?? null,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at ?? null,
        confirmed: Boolean(u.email_confirmed_at),
        isGuest: Boolean(u.is_anonymous),
      });
    }
    if (data.users.length < PAGE) return { users, truncated: false };
  }
  return { users, truncated: true };
}

type ProfileDb = {
  id: string;
  display_name: string | null;
  plan: string | null;
  stripe_customer_id: string | null;
  plan_renews_at: string | null;
  trial_used_at: string | null;
  weekly_report: boolean | null;
};
type UsageDb = { user_id: string; kind: UsageRow["kind"]; day: string; count: number };
type DatasetDb = { id: string; owner_id: string; name: string; source_filename: string | null; row_count: number; created_at: string };

/** All accounts, profiles, recent usage and spreadsheet totals, read once per request. */
export const loadSnapshot = cache(async (): Promise<Snapshot> => {
  await requireAdmin();
  const admin = createAdminClient();
  const since = new Date(Date.now() - USAGE_DAYS * 86_400_000).toISOString().slice(0, 10);

  const [authUsers, profiles, usage, datasets] = await Promise.all([
    listAuthUsers(admin),
    readAll<ProfileDb>((from, to) =>
      admin
        .from("profiles")
        .select("id, display_name, plan, stripe_customer_id, plan_renews_at, trial_used_at, weekly_report")
        .order("id")
        .range(from, to)
        .returns<ProfileDb[]>(),
    ),
    readAll<UsageDb>((from, to) =>
      admin.from("usage_counters").select("user_id, kind, day, count").gte("day", since).order("day").order("user_id").range(from, to).returns<UsageDb[]>(),
    ),
    readAll<DatasetDb>((from, to) =>
      admin
        .from("datasets")
        .select("id, owner_id, name, source_filename, row_count, created_at")
        .order("created_at")
        .range(from, to)
        .returns<DatasetDb[]>(),
    ),
  ]);

  return {
    users: authUsers.users,
    profiles: profiles.rows.map(
      (p): ProfileRow => ({
        id: p.id,
        displayName: p.display_name,
        plan: p.plan === "pro" ? "pro" : "free",
        stripeCustomerId: p.stripe_customer_id,
        planRenewsAt: p.plan_renews_at,
        trialUsedAt: p.trial_used_at,
        weeklyReport: Boolean(p.weekly_report),
      }),
    ),
    usage: usage.rows.map((r): UsageRow => ({ userId: r.user_id, kind: r.kind, day: r.day, count: r.count })),
    datasets: datasets.rows.map(
      (d): DatasetRowInfo => ({ id: d.id, ownerId: d.owner_id, name: d.name, sourceFilename: d.source_filename, rowCount: d.row_count, createdAt: d.created_at }),
    ),
    truncated: authUsers.truncated || profiles.truncated || usage.truncated || datasets.truncated,
  };
});

/* --------------------------------- Stripe --------------------------------- */

export type PaymentRow = {
  id: string;
  created: number;
  amount: number;
  amountRefunded: number;
  currency: string;
  status: "succeeded" | "pending" | "failed";
  refunded: boolean;
  email: string | null;
  customerId: string | null;
  description: string | null;
  card: string | null;
  failureMessage: string | null;
  receiptUrl: string | null;
};

export type SubscriptionRow = SubscriptionLike & {
  customerId: string | null;
  email: string | null;
  createdAt: number;
  /** End of the current period, unix seconds. */
  periodEnd: number | null;
  trialEnd: number | null;
};

export type PaymentsData = {
  payments: PaymentRow[];
  subscriptions: SubscriptionRow[];
  /** More charges or subscriptions existed than were read. */
  truncated: boolean;
};

const PAYMENTS_WINDOW_DAYS = 90;
const MAX_CHARGES = 500;
const MAX_SUBSCRIPTIONS = 500;

function idOf(value: string | { id: string } | null | undefined): string | null {
  return typeof value === "string" ? value : (value?.id ?? null);
}

export function toPaymentRow(charge: Stripe.Charge): PaymentRow {
  const card = charge.payment_method_details?.card;
  return {
    id: charge.id,
    created: charge.created,
    amount: charge.amount,
    amountRefunded: charge.amount_refunded,
    currency: charge.currency,
    status: charge.status === "succeeded" ? "succeeded" : charge.status === "failed" ? "failed" : "pending",
    refunded: charge.refunded,
    email: charge.billing_details?.email ?? charge.receipt_email ?? null,
    customerId: idOf(charge.customer),
    description: charge.description ?? null,
    card: card ? `${card.brand} ····${card.last4}` : null,
    failureMessage: charge.failure_message ?? null,
    receiptUrl: charge.receipt_url ?? null,
  };
}

function intervalOf(value: string | undefined): SubscriptionLike["interval"] {
  return value === "year" || value === "week" || value === "day" ? value : "month";
}

export function toSubscriptionRow(sub: Stripe.Subscription): SubscriptionRow {
  const customer = typeof sub.customer === "object" && sub.customer && !("deleted" in sub.customer && sub.customer.deleted) ? sub.customer : null;
  const items = sub.items.data;
  const first = items[0];
  const price = first?.price;
  return {
    id: sub.id,
    status: sub.status,
    currency: sub.currency,
    // One period's cost: every item's unit price times its quantity.
    periodAmount: items.reduce((total, item) => total + (item.price?.unit_amount ?? 0) * (item.quantity ?? 1), 0),
    interval: intervalOf(price?.recurring?.interval),
    intervalCount: price?.recurring?.interval_count ?? 1,
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
    customerId: idOf(sub.customer),
    email: customer && "email" in customer ? (customer.email ?? null) : null,
    createdAt: sub.created,
    periodEnd: first?.current_period_end ?? null,
    trialEnd: sub.trial_end ?? null,
  };
}

export type PaymentsResult = { ok: true; data: PaymentsData } | { ok: false; reason: "not_configured" | "failed" };

/** Recent charges and every subscription from Stripe (read-only). */
export const loadPayments = cache(async (): Promise<PaymentsResult> => {
  await requireAdmin();
  const stripe = getStripe();
  if (!stripe) return { ok: false, reason: "not_configured" };
  try {
    const since = Math.floor(Date.now() / 1000) - PAYMENTS_WINDOW_DAYS * 86_400;
    const [charges, subscriptions] = await Promise.all([
      stripe.charges.list({ limit: 100, created: { gte: since } }).autoPagingToArray({ limit: MAX_CHARGES }),
      stripe.subscriptions.list({ status: "all", limit: 100, expand: ["data.customer"] }).autoPagingToArray({ limit: MAX_SUBSCRIPTIONS }),
    ]);
    return {
      ok: true,
      data: {
        payments: charges.map(toPaymentRow),
        subscriptions: subscriptions.map(toSubscriptionRow),
        truncated: charges.length >= MAX_CHARGES || subscriptions.length >= MAX_SUBSCRIPTIONS,
      },
    };
  } catch (error) {
    // Never log the payload: it holds customer details.
    console.error("[admin] Stripe read failed", error instanceof Error ? error.message : "unknown error");
    return { ok: false, reason: "failed" };
  }
});

/** The dashboard link for a Stripe object, in the right mode. */
export function stripeDashboardUrl(path: "payments" | "customers" | "subscriptions", id: string): string {
  const test = getAdminSetup().stripeTestMode ? "test/" : "";
  return `https://dashboard.stripe.com/${test}${path}/${encodeURIComponent(id)}`;
}

/* ------------------------------- One person ------------------------------- */

export type UserDetail = {
  id: string;
  email: string;
  confirmed: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  profile: ProfileRow | null;
  spreadsheets: DatasetRowInfo[];
  usage: UsageRow[];
  changesTotal: number;
  lastChangeAt: string | null;
  chatThreads: number;
};

export async function loadUserDetail(id: string): Promise<UserDetail | null> {
  await requireAdmin();
  const admin = createAdminClient();
  const since = new Date(Date.now() - USAGE_DAYS * 86_400_000).toISOString().slice(0, 10);

  const { data: authData, error: authError } = await admin.auth.admin.getUserById(id);
  if (authError || !authData.user || authData.user.is_anonymous) return null;
  const u = authData.user;

  const [profile, datasets, usage, changes, lastChange, threads] = await Promise.all([
    admin
      .from("profiles")
      .select("id, display_name, plan, stripe_customer_id, plan_renews_at, trial_used_at, weekly_report")
      .eq("id", id)
      .maybeSingle<ProfileDb>(),
    admin
      .from("datasets")
      .select("id, owner_id, name, source_filename, row_count, created_at")
      .eq("owner_id", id)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<DatasetDb[]>(),
    admin.from("usage_counters").select("user_id, kind, day, count").eq("user_id", id).gte("day", since).returns<UsageDb[]>(),
    admin.from("dataset_changes").select("id", { count: "exact", head: true }).eq("owner_id", id),
    admin.from("dataset_changes").select("created_at").eq("owner_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle<{ created_at: string }>(),
    admin.from("chat_threads").select("id", { count: "exact", head: true }).eq("owner_id", id),
  ]);

  const p = profile.data;
  return {
    id: u.id,
    email: u.email ?? "(no email)",
    confirmed: Boolean(u.email_confirmed_at),
    createdAt: u.created_at,
    lastSignInAt: u.last_sign_in_at ?? null,
    profile: p
      ? {
          id: p.id,
          displayName: p.display_name,
          plan: p.plan === "pro" ? "pro" : "free",
          stripeCustomerId: p.stripe_customer_id,
          planRenewsAt: p.plan_renews_at,
          trialUsedAt: p.trial_used_at,
          weeklyReport: Boolean(p.weekly_report),
        }
      : null,
    spreadsheets: (datasets.data ?? []).map(
      (d): DatasetRowInfo => ({ id: d.id, ownerId: d.owner_id, name: d.name, sourceFilename: d.source_filename, rowCount: d.row_count, createdAt: d.created_at }),
    ),
    usage: (usage.data ?? []).map((r): UsageRow => ({ userId: r.user_id, kind: r.kind, day: r.day, count: r.count })),
    changesTotal: changes.count ?? 0,
    lastChangeAt: lastChange.data?.created_at ?? null,
    chatThreads: threads.count ?? 0,
  };
}

/** One customer's charges and subscriptions, for the person's page. */
export async function loadCustomerBilling(customerId: string): Promise<PaymentsResult> {
  await requireAdmin();
  const stripe = getStripe();
  if (!stripe) return { ok: false, reason: "not_configured" };
  try {
    const [charges, subscriptions] = await Promise.all([
      stripe.charges.list({ customer: customerId, limit: 24 }),
      stripe.subscriptions.list({ customer: customerId, status: "all", limit: 10, expand: ["data.customer"] }),
    ]);
    return { ok: true, data: { payments: charges.data.map(toPaymentRow), subscriptions: subscriptions.data.map(toSubscriptionRow), truncated: false } };
  } catch (error) {
    console.error("[admin] Stripe customer read failed", error instanceof Error ? error.message : "unknown error");
    return { ok: false, reason: "failed" };
  }
}
