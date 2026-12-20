import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/billing/stripe";
import { isConfigured } from "@/lib/env";
import { runAlertChecks } from "@/lib/email/alert-check";
import { createAlertCheckDeps } from "@/lib/email/alert-check-deps";
import { isAuthorizedCron } from "@/lib/email/cron-auth";
import { getEmailConfig } from "@/lib/email/resend";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET /api/cron/alerts: the daily check of every active alert; emails the owner when one trips.
 * Called by Vercel Cron (vercel.json) with `Authorization: Bearer $CRON_SECRET`. Without a matching secret it
 * answers 401 and does nothing. Alerts also show inside the app without this job; it only adds the email.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET?.trim())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  if (!isConfigured.serviceRole()) {
    return NextResponse.json(
      { ok: false, status: "service_role_missing", message: "SUPABASE_SERVICE_ROLE_KEY is not set. Nothing was checked." },
      { headers: NO_STORE },
    );
  }

  try {
    // No email settings still records which alerts are tripped; it just cannot send the message.
    const summary = await runAlertChecks(createAlertCheckDeps(createAdminClient(), getEmailConfig(), appBaseUrl()));
    return NextResponse.json({ ok: true, emailConfigured: getEmailConfig() !== null, ...summary }, { headers: NO_STORE });
  } catch (error) {
    console.error("[alerts] run failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ ok: false, error: "run_failed" }, { status: 500, headers: NO_STORE });
  }
}
