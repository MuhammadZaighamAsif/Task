/**
 * Content-Security-Policy builder. Pure (no env, no Next imports) so it is unit
 * tested; `src/proxy.ts` feeds it the per-request nonce and environment.
 *
 * What the app really loads:
 * - scripts: its own bundles (nonce + 'strict-dynamic'), the optional Plausible script
 * - styles: its own CSS plus inline style attributes/tags from Tailwind, Sonner and
 *   Base UI, so 'unsafe-inline' is allowed for styles only (a nonce here would
 *   make browsers ignore 'unsafe-inline')
 * - connections: same origin, Supabase (REST + realtime websocket), Plausible events
 * - Stripe Checkout and the billing portal are full-page redirects, so Stripe is
 *   only listed in `form-action` (a form that posts and is redirected there)
 */

export type CspOptions = {
  /** Fresh, unguessable value for this request (see `generateNonce`). */
  nonce: string;
  /** Development needs 'unsafe-eval' (React debugging) and the HMR websocket. */
  isDev?: boolean;
  /** `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`; the Plausible origin is allowed only when set. */
  plausibleDomain?: string;
  /** `NEXT_PUBLIC_SUPABASE_URL`; allowed too when it is a custom domain, not *.supabase.co. */
  supabaseUrl?: string;
  /** Add `upgrade-insecure-requests` (production, enforcing only: it is ignored in report-only). */
  upgradeInsecureRequests?: boolean;
};

export const PLAUSIBLE_ORIGIN = "https://plausible.io";

const SUPABASE_HOSTS = ["https://*.supabase.co", "wss://*.supabase.co"];
const STRIPE_FORM_TARGETS = ["https://checkout.stripe.com", "https://billing.stripe.com"];

/** A random per-request nonce. Uses Web Crypto, so it works in the proxy and in tests. */
export function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** `https://host` and `wss://host` for a custom Supabase domain; empty for *.supabase.co or bad input. */
function customSupabaseOrigins(supabaseUrl: string | undefined): string[] {
  if (!supabaseUrl) return [];
  try {
    const { protocol, host, hostname } = new URL(supabaseUrl);
    if (protocol !== "https:" && protocol !== "http:") return [];
    if (hostname.endsWith(".supabase.co")) return [];
    return [`${protocol}//${host}`, `${protocol === "https:" ? "wss:" : "ws:"}//${host}`];
  } catch {
    return [];
  }
}

export function buildCsp({
  nonce,
  isDev = false,
  plausibleDomain,
  supabaseUrl,
  upgradeInsecureRequests = false,
}: CspOptions): string {
  const plausible = plausibleDomain ? [PLAUSIBLE_ORIGIN] : [];

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'strict-dynamic' lets nonce-trusted bundles load their own chunks; host sources are then ignored.
    "script-src": ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...plausible, ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    "connect-src": [
      "'self'",
      ...SUPABASE_HOSTS,
      ...customSupabaseOrigins(supabaseUrl),
      ...plausible,
      ...(isDev ? ["ws:", "wss:"] : []),
    ],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'", ...STRIPE_FORM_TARGETS],
    "frame-ancestors": ["'none'"],
  };

  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (upgradeInsecureRequests) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

/** Report-only until `CSP_ENFORCE=true`, so a wrong policy can never break the app unseen. */
export function cspHeaderName(enforce: boolean): "Content-Security-Policy" | "Content-Security-Policy-Report-Only" {
  return enforce ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
}

export function isCspEnforced(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true";
}
