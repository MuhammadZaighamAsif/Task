import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/billing/stripe";
import { isConfigured } from "@/lib/env";
import { isAuthorizedCron } from "@/lib/email/cron-auth";
import { getEmailConfig } from "@/lib/email/resend";
import { runWeeklyReports } from "@/lib/email/weekly-report";
import { createWeeklyReportDeps } from "@/lib/email/weekly-report-deps";
import { createAdminClient } from "@/lib/supabase/admin";

// Health-checking up to five large spreadsheets per user takes a while.
export const maxDuration = 300;

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET /api/cron/weekly-report: emails the weekly data health report to Pro users who turned it on.
 * Called by Vercel Cron (vercel.json) with `Authorization: Bearer $CRON_SECRET`. Not a user-facing
 * route: without a matching secret it answers 401 and does nothing.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET?.trim())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }

  const email = getEmailConfig();
  if (!email) {
    return NextResponse.json(
      { ok: false, status: "email_not_configured", message: "Set RESEND_API_KEY and EMAIL_FROM to send reports. Nothing was sent.", sent: 0 },
      { headers: NO_STORE },
    );
  }
  if (!isConfigured.serviceRole()) {
    return NextResponse.json(
      { ok: false, status: "service_role_missing", message: "SUPABASE_SERVICE_ROLE_KEY is not set. Nothing was sent.", sent: 0 },
      { headers: NO_STORE },
    );
  }

  try {
    const summary = await runWeeklyReports(createWeeklyReportDeps(createAdminClient(), email, appBaseUrl()));
    return NextResponse.json({ ok: true, ...summary }, { headers: NO_STORE });
  } catch (error) {
    console.error("[weekly-report] run failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ ok: false, error: "run_failed" }, { status: 500, headers: NO_STORE });
  }
}
