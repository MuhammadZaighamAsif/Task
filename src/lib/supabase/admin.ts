import "server-only";

import { createClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

/**
 * Service-role client. Bypasses row-level security, so use it only on the
 * server, only after checking authorization yourself, and only for:
 * - Stripe webhooks writing plan fields
 * - serving unlisted worlds by share slug (with secrets removed)
 */
export function createAdminClient() {
  const key = serverEnv.supabaseServiceRoleKey();
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  }
  return createClient(publicEnv.supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
