import { safeNextPath } from "./redirect";

export type AuthInterval = "month" | "year";

export type AuthParams = {
  /** Validated relative path, or null. */
  next: string | null;
  upgrade: boolean;
  plan: "pro" | null;
  interval: AuthInterval | null;
};

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseInterval(value: string | undefined): AuthInterval | null {
  if (value === "month" || value === "monthly") return "month";
  if (value === "year" || value === "yearly" || value === "annual") return "year";
  return null;
}

/** Read and validate the params that sign-in / sign-up pages carry along. */
export function parseAuthParams(raw: RawParams): AuthParams {
  const plan = first(raw.plan) === "pro" ? "pro" : null;
  return {
    next: safeNextPath(raw.next),
    upgrade: first(raw.upgrade) === "1",
    plan,
    interval: plan ? parseInterval(first(raw.interval)) : null,
  };
}

/** Where to send the user after a successful sign-in or sign-up. */
export function authDestination(params: Pick<AuthParams, "next" | "plan" | "interval">): string {
  if (params.next) return params.next;
  if (params.plan) {
    const search = new URLSearchParams({ plan: params.plan });
    if (params.interval) search.set("interval", params.interval);
    return `/checkout?${search.toString()}`;
  }
  return "/dashboard";
}
