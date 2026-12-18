import { NextResponse } from "next/server";
import { z } from "zod";
import { getViewer } from "@/lib/entitlements";
import { buildCheckoutSessionParams } from "@/lib/billing/checkout-params";
import { isSafeRelativePath, withQueryParam } from "@/lib/billing/paths";
import { getProfileExtras, isTrialEligible } from "@/lib/billing/profile-extras";
import { appBaseUrl, getStripe, isBillingAvailable, priceIdForInterval } from "@/lib/billing/stripe";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";


const bodySchema = z.object({
  interval: z.enum(["month", "year"]),
  returnTo: z
    .string()
    .refine(isSafeRelativePath, "returnTo must be a relative path")
    .optional(),
});

function isMissingResource(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "resource_missing"
  );
}

export async function POST(request: Request) {
  const viewer = await getViewer({ verify: true });
  if (!viewer || viewer.isGuest) {
    return NextResponse.json({ error: "account_required" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input", message: "Body must be JSON." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_input", message: "Expected { interval: 'month' | 'year', returnTo?: '/path' }." },
      { status: 400 },
    );
  }
  const { interval, returnTo } = parsed.data;

  if (viewer.plan === "pro") {
    return NextResponse.json({ error: "already_pro" }, { status: 409 });
  }

  const stripe = getStripe();
  const price = priceIdForInterval(interval);
  if (!stripe || !price || !isBillingAvailable()) {
    return NextResponse.json({ error: "billing_unavailable" }, { status: 503 });
  }

  const userId = viewer.user.id;
  const admin = createAdminClient();

  try {
    const supabase = await createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("stripe_customer_id")
      .eq("id", userId)
      .maybeSingle<{ stripe_customer_id: string | null }>();

    const createCustomer = async (): Promise<string> => {
      const customer = await stripe.customers.create({
        email: viewer.user.email ?? undefined,
        metadata: { userId },
      });
      const { error } = await admin
        .from("profiles")
        .update({ stripe_customer_id: customer.id })
        .eq("id", userId);
      if (error) throw new Error(`Could not store Stripe customer: ${error.message}`);
      return customer.id;
    };

    const base = appBaseUrl();
    const cancelTarget = returnTo ?? "/pricing";
    const successTarget = returnTo ?? "/dashboard/billing";
    // Read apart from the plan lookup: a missing column means "no trial", never "not Pro".
    const trial = isTrialEligible(viewer.plan, await getProfileExtras(userId));
    const buildSession = (customer: string) =>
      stripe.checkout.sessions.create(
        buildCheckoutSessionParams({
          price,
          customer,
          userId,
          trial,
          successUrl: `${base}/billing/return?session_id={CHECKOUT_SESSION_ID}&next=${encodeURIComponent(successTarget)}`,
          cancelUrl: `${base}${withQueryParam(cancelTarget, "checkout", "cancelled")}`,
        }),
      );

    let customerId = profile?.stripe_customer_id ?? (await createCustomer());
    let session;
    try {
      session = await buildSession(customerId);
    } catch (error) {
      // A stored customer can disappear (for example after a test-mode reset): start fresh once.
      if (!profile?.stripe_customer_id || !isMissingResource(error)) throw error;
      customerId = await createCustomer();
      session = await buildSession(customerId);
    }

    if (!session.url) {
      return NextResponse.json({ error: "checkout_failed", message: "Stripe did not return a checkout URL." }, { status: 502 });
    }
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[billing] checkout failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json(
      { error: "checkout_failed", message: "We couldn't start checkout. Please try again." },
      { status: 502 },
    );
  }
}
