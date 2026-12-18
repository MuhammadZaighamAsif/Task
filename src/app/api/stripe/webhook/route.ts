import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { getStripe } from "@/lib/billing/stripe";
import { processStripeEvent } from "@/lib/billing/webhook";
import { createAdminClient } from "@/lib/supabase/admin";


/** Postgres unique-violation code, returned when the event id was already stored. */
const UNIQUE_VIOLATION = "23505";

export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = serverEnv.stripeWebhookSecret();
  if (!stripe || !secret || !serverEnv.supabaseServiceRoleKey()) {
    return NextResponse.json({ error: "billing_unavailable" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "missing_signature" }, { status: 400 });
  }

  // The raw body is required for signature verification: do not parse it first.
  const body = await request.text();

  let event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  const admin = createAdminClient();

  // Idempotency: claim the event id first. A duplicate means we already handled (or are handling) it.
  const { error: claimError } = await admin
    .from("stripe_events")
    .insert({ event_id: event.id, type: event.type });
  if (claimError) {
    if (claimError.code === UNIQUE_VIOLATION) {
      return NextResponse.json({ received: true, duplicate: true });
    }
    console.error("[stripe-webhook] could not record event", event.id, claimError.code);
    return NextResponse.json({ error: "event_store_failed" }, { status: 500 });
  }

  try {
    const { handled } = await processStripeEvent(stripe, admin, event);
    return NextResponse.json({ received: true, handled });
  } catch (error) {
    // Release the claim so Stripe's retry is processed rather than skipped as a duplicate.
    await admin.from("stripe_events").delete().eq("event_id", event.id);
    console.error(
      "[stripe-webhook] processing failed",
      event.id,
      event.type,
      error instanceof Error ? error.message : "unknown error",
    );
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}
