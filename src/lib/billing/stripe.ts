import "server-only";

import Stripe from "stripe";
import { isConfigured, serverEnv } from "@/lib/env";

let client: Stripe | null = null;

/**
 * Lazy Stripe singleton. Returns null when Stripe is not configured, so
 * callers can answer `billing_unavailable` instead of crashing.
 * The API version is left to the SDK's pinned default.
 */
export function getStripe(): Stripe | null {
  const key = serverEnv.stripeSecretKey();
  if (!key) return null;
  if (!client) {
    client = new Stripe(key, { maxNetworkRetries: 2 });
  }
  return client;
}

export type BillingInterval = "month" | "year";

/** Stripe price id for the chosen interval, or undefined when not configured. */
export function priceIdForInterval(interval: BillingInterval): string | undefined {
  return interval === "year" ? serverEnv.stripePriceProYearly() : serverEnv.stripePriceProMonthly();
}

/** True when checkout can run: Stripe keys, both prices and the service-role key (for plan writes). */
export function isBillingAvailable(): boolean {
  return isConfigured.stripe() && isConfigured.serviceRole();
}

/** Absolute base URL of the app without a trailing slash. */
export function appBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}
