/**
 * Plan definitions and limits. The server is the only place these are
 * enforced; the UI reads them to explain limits and paywalls.
 */
export type Plan = "free" | "pro";

/**
 * Metered usage kinds. Must match the check constraint on usage_counters.kind
 * (the database names are historical; the labels below are what users see).
 */
export type UsageKind = "generation" | "npc_message" | "regeneration";

/** What each usage kind meters in this product. */
export const USAGE_LABELS: Record<UsageKind, string> = {
  npc_message: "AI messages",
  generation: "Health checks",
  regeneration: "File imports",
};

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export type PlanLimits = {
  /** Daily usage caps. Pro caps are fair-use ceilings, not product limits. */
  daily: Record<UsageKind, number>;
  /** Datasets (uploaded files) a user may keep. */
  datasets: number;
  /** Rows per dataset. */
  rowsPerDataset: number;
  /** Pro-only features (full change history, exports without branding, …). */
  proFeatures: boolean;
};

export function getPlanLimits(plan: Plan): PlanLimits {
  if (plan === "pro") {
    return {
      daily: { npc_message: 500, generation: 50, regeneration: 100 },
      datasets: 100,
      rowsPerDataset: 20_000,
      proFeatures: true,
    };
  }
  return {
    daily: {
      npc_message: intFromEnv("FREE_NPC_MESSAGES_PER_DAY", 15),
      generation: 3,
      regeneration: 5,
    },
    datasets: intFromEnv("FREE_DATASET_LIMIT", 1),
    rowsPerDataset: 500,
    proFeatures: false,
  };
}

export const PRICING = {
  monthly: { amount: 8, label: "$8 / month" },
  yearly: { amount: 64, label: "$64 / year", note: "Save 33%" },
} as const;

/** Stable error code returned by any API that hits a plan limit (HTTP 402). */
export const LIMIT_REACHED = "limit_reached" as const;

export type LimitReachedBody = {
  error: typeof LIMIT_REACHED;
  /** Which limit was hit, so the UI can show the right paywall copy. */
  limit: UsageKind | "pro_feature" | "datasets" | "rows";
  used?: number;
  max?: number;
};
