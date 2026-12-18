import { NextResponse } from "next/server";
import { getViewer } from "@/lib/entitlements";
import { appBaseUrl, getStripe, isBillingAvailable } from "@/lib/billing/stripe";
import { createClient } from "@/lib/supabase/server";


export async function POST() {
  const viewer = await getViewer({ verify: true });
  if (!viewer || viewer.isGuest) {
    return NextResponse.json({ error: "account_required" }, { status: 401 });
  }

  const stripe = getStripe();
  if (!stripe || !isBillingAvailable()) {
    return NextResponse.json({ error: "billing_unavailable" }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", viewer.user.id)
    .maybeSingle<{ stripe_customer_id: string | null }>();

  if (!profile?.stripe_customer_id) {
    return NextResponse.json(
      { error: "no_billing_account", message: "There's no billing account to manage yet." },
      { status: 400 },
    );
  }

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: profile.stripe_customer_id,
      return_url: `${appBaseUrl()}/dashboard/billing`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[billing] portal failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json(
      {
        error: "portal_failed",
        message: "We couldn't open the billing portal. Make sure the customer portal is enabled in Stripe.",
      },
      { status: 502 },
    );
  }
}
