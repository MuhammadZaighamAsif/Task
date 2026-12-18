"use client";

/** Browser-side helpers that call the billing routes. All entitlement decisions stay on the server. */

export type CheckoutInterval = "month" | "year";

export type CheckoutOutcome =
  | { status: "redirecting" }
  | { status: "account_required" }
  | { status: "unavailable" }
  | { status: "already_pro" }
  | { status: "error"; message: string };

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await response.json();
    return data !== null && typeof data === "object" ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function messageOf(data: Record<string, unknown>, fallback: string): string {
  return typeof data.message === "string" && data.message ? data.message : fallback;
}

/** Create a Checkout Session and send the browser to Stripe. */
export async function startCheckout(interval: CheckoutInterval, returnTo?: string): Promise<CheckoutOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ interval, returnTo }),
    });
  } catch {
    return { status: "error", message: "We couldn't reach the server. Check your connection and try again." };
  }

  const data = await readJson(response);
  if (response.ok && typeof data.url === "string") {
    window.location.href = data.url;
    return { status: "redirecting" };
  }
  if (response.status === 401) return { status: "account_required" };
  if (response.status === 409) return { status: "already_pro" };
  if (response.status === 503) return { status: "unavailable" };
  return { status: "error", message: messageOf(data, "We couldn't start checkout. Please try again.") };
}

export type PortalOutcome =
  | { status: "redirecting" }
  | { status: "unavailable" }
  | { status: "error"; message: string };

/** Open the Stripe Billing Portal. */
export async function openBillingPortal(): Promise<PortalOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/billing/portal", { method: "POST" });
  } catch {
    return { status: "error", message: "We couldn't reach the server. Check your connection and try again." };
  }
  const data = await readJson(response);
  if (response.ok && typeof data.url === "string") {
    window.location.href = data.url;
    return { status: "redirecting" };
  }
  if (response.status === 503) return { status: "unavailable" };
  return { status: "error", message: messageOf(data, "We couldn't open billing. Please try again.") };
}

/** The current page path (with query, minus one-shot billing params) for use as `returnTo`. */
export function currentReturnTo(): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("upgraded");
  url.searchParams.delete("checkout");
  const query = url.searchParams.toString();
  return `${url.pathname}${query ? `?${query}` : ""}`;
}

export function signupUrlForUpgrade(returnTo: string): string {
  return `/signup?next=${encodeURIComponent(returnTo)}&upgrade=1`;
}

/** Whether the free trial would be offered to this visitor. Display only; the server decides at checkout. */
export async function fetchTrialEligibility(): Promise<boolean> {
  try {
    const response = await fetch("/api/billing/trial", { cache: "no-store" });
    if (!response.ok) return false;
    const data = await readJson(response);
    return data.eligible === true;
  } catch {
    return false;
  }
}
