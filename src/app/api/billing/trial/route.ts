import { NextResponse } from "next/server";
import { getProfileExtras, isTrialEligible } from "@/lib/billing/profile-extras";
import { getViewer } from "@/lib/entitlements";

/**
 * GET /api/billing/trial: whether this visitor would be offered the free trial,
 * so the upgrade prompt can say "Start 7-day free trial". Display only: the
 * checkout route decides again on the server. People without an account yet
 * have never had a trial.
 */
export async function GET() {
  const viewer = await getViewer();
  const eligible = !viewer || viewer.isGuest ? true : isTrialEligible(viewer.plan, await getProfileExtras(viewer.user.id));
  return NextResponse.json({ eligible }, { headers: { "Cache-Control": "no-store" } });
}
