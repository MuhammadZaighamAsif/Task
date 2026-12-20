/**
 * Environment access. Public values are inlined at build time; server values
 * are read lazily so that a missing optional key (Gemini, Stripe) never
 * crashes the app. Features check `isConfigured` and fall back gracefully.
 */

import { parseAdminEmails } from "@/lib/admin/config";

export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
};

function read(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

/** Server-only values. Never import into Client Components. */
export const serverEnv = {
  supabaseServiceRoleKey: () => read("SUPABASE_SERVICE_ROLE_KEY"),
  geminiApiKey: () => read("GEMINI_API_KEY"),
  // Fallback is Google's rolling alias, so it never points at a retired model.
  geminiModel: () => read("GEMINI_MODEL") ?? "gemini-flash-latest",
  /**
   * Models tried in order when the primary is overloaded, rate limited,
   * missing or too slow. Comma-separated. Defaults to Google's lite alias.
   */
  geminiFallbackModels: () =>
    (read("GEMINI_FALLBACK_MODELS") ?? "gemini-flash-lite-latest")
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean),
  /** Emails allowed into /admin (ADMIN_EMAILS, comma separated). Empty means nobody. */
  adminEmails: () => parseAdminEmails(process.env.ADMIN_EMAILS),
  stripeSecretKey: () => read("STRIPE_SECRET_KEY"),
  stripeWebhookSecret: () => read("STRIPE_WEBHOOK_SECRET"),
  stripePriceProMonthly: () => read("STRIPE_PRICE_PRO_MONTHLY"),
  stripePriceProYearly: () => read("STRIPE_PRICE_PRO_YEARLY"),
};

export const isConfigured = {
  gemini: () => Boolean(serverEnv.geminiApiKey()),
  stripe: () =>
    Boolean(
      serverEnv.stripeSecretKey() &&
        serverEnv.stripePriceProMonthly() &&
        serverEnv.stripePriceProYearly(),
    ),
  serviceRole: () => Boolean(serverEnv.supabaseServiceRoleKey()),
};
