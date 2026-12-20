import "server-only";

import { cache } from "react";
import { effectivePlan } from "@/lib/admin/config";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getPlanLimits, type Plan, type PlanLimits, type UsageKind } from "@/lib/plans";

/** The profile fields shown in the app (display name, plan, renewal). */
export type ViewerProfile = {
  displayName: string | null;
  plan: Plan;
  planRenewsAt: string | null;
  hasBillingAccount: boolean;
  /** When the account was created (ISO), or null if the profile row is missing. */
  createdAt: string | null;
};

export type Viewer = {
  user: { id: string; email: string | null };
  isGuest: boolean;
  plan: Plan;
  limits: PlanLimits;
  profile: ViewerProfile;
};

type ProfileRow = {
  display_name: string | null;
  plan: Plan;
  plan_renews_at: string | null;
  stripe_customer_id: string | null;
  created_at: string | null;
};

/**
 * One lookup per request, however many components ask for the viewer.
 * `verify` asks the Auth server (a network call) instead of checking the signed
 * token locally; it is used for account and billing changes.
 */
const loadViewer = cache(async (verify: boolean): Promise<Viewer | null> => {
  const supabase = await createClient();

  let user: Viewer["user"];
  let isGuest: boolean;
  if (verify) {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    user = { id: data.user.id, email: data.user.email ?? null };
    isGuest = Boolean(data.user.is_anonymous);
  } else {
    // The signature is verified locally against the project's cached public keys,
    // so this costs no round trip. Row-level security still guards every query.
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub) return null;
    user = { id: claims.sub, email: typeof claims.email === "string" && claims.email ? claims.email : null };
    isGuest = claims.is_anonymous === true;
  }

  const { data: row } = await supabase
    .from("profiles")
    .select("display_name, plan, plan_renews_at, stripe_customer_id, created_at")
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();

  // Admins (ADMIN_EMAILS) always have Pro, whatever is stored or billed.
  const plan: Plan = effectivePlan(row?.plan === "pro" ? "pro" : "free", user.email, serverEnv.adminEmails(), isGuest);
  return {
    user,
    isGuest,
    plan,
    limits: getPlanLimits(plan),
    profile: {
      displayName: row?.display_name ?? null,
      plan,
      planRenewsAt: row?.plan_renews_at ?? null,
      hasBillingAccount: Boolean(row?.stripe_customer_id),
      createdAt: row?.created_at ?? null,
    },
  };
});

/**
 * Just "is someone signed in?" for read-only requests: the token is checked locally (no network),
 * and the plan lookup is skipped. Row-level security still guards every query.
 */
export const getSignedInUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub || claims.is_anonymous === true) return null;
  return claims.sub;
});

/**
 * The current user with their plan, or null when there is no session at all.
 * Plan is read from `profiles` on the server; never trust the client for it.
 * Pass `{ verify: true }` for sensitive changes (deleting the account, billing).
 */
export async function getViewer(options: { verify?: boolean } = {}): Promise<Viewer | null> {
  return loadViewer(options.verify === true);
}

export type UsageResult = { allowed: boolean; used: number; max: number };

/**
 * Atomically consume one unit of daily usage for the current user.
 * Returns allowed=false (without consuming) when the plan limit is reached.
 */
export async function consumeUsage(viewer: Viewer, kind: UsageKind): Promise<UsageResult> {
  const supabase = await createClient();
  const max = viewer.limits.daily[kind];
  const { data, error } = await supabase
    .rpc("consume_usage", { p_kind: kind, p_limit: max })
    .single<{ allowed: boolean; used: number }>();
  if (error || !data) {
    throw new Error(`Usage check failed: ${error?.message ?? "no result"}`);
  }
  return { allowed: data.allowed, used: data.used, max };
}

/**
 * Give back one unit of today's usage, e.g. when AI generation failed after
 * the unit was consumed. Best effort: a failed refund is logged, not thrown.
 *
 * It runs with the service role on purpose: a refund that signed-in users could call themselves
 * would let anyone reset their own daily limits from the browser.
 */
export async function refundUsage(kind: UsageKind): Promise<void> {
  try {
    const userId = await getSignedInUserId();
    if (!userId) return;
    const { error } = await createAdminClient().rpc("refund_usage_for", { p_user: userId, p_kind: kind });
    if (error) console.error("[refundUsage]", error.message);
  } catch (error) {
    console.error("[refundUsage]", error instanceof Error ? error.message : "failed");
  }
}

type UsageToday = Record<UsageKind, { used: number; max: number }>;

/** Today's usage for the current user, for display ("12 of 15 left"). Shared within a request. */
export const getUsageToday = cache(async (viewer: Viewer): Promise<UsageToday> => {
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from("usage_counters")
    .select("kind, count")
    .eq("user_id", viewer.user.id)
    .eq("day", today);

  const used = (kind: UsageKind) => data?.find((r) => r.kind === kind)?.count ?? 0;
  return {
    generation: { used: used("generation"), max: viewer.limits.daily.generation },
    npc_message: { used: used("npc_message"), max: viewer.limits.daily.npc_message },
    regeneration: { used: used("regeneration"), max: viewer.limits.daily.regeneration },
  };
});

/** The current user's profile fields. Already loaded with the viewer, so this makes no query. */
export async function getProfile(viewer: Viewer): Promise<ViewerProfile> {
  return viewer.profile;
}
