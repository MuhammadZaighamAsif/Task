import type { Instrumentation } from "next";
import { formatRequestError } from "@/lib/security/error-log";

export function register() {
  // Nothing to start. A vendor SDK (for example Sentry's `Sentry.init`) would be
  // initialised here later.
}

/**
 * Vendor-free error monitoring: one structured JSON line per server error, easy
 * to search in the host's log viewer. Later step: forward the same fields to
 * Sentry (`Sentry.captureRequestError`) without changing the call sites.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  try {
    console.error(
      JSON.stringify(formatRequestError(error, { path: request.path, method: request.method }, context)),
    );
  } catch {
    // Monitoring must never throw into the request.
  }
};
