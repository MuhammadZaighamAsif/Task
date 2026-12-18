/**
 * Optional, cookie-less product analytics (Plausible). Everything here is a
 * no-op unless NEXT_PUBLIC_PLAUSIBLE_DOMAIN is set, so the feature is dormant
 * by default and never blocks the UI. Never pass personal data or row contents
 * as props: names of events and a few coarse values only.
 */

export type AnalyticsEvent =
  | "signup"
  | "upload"
  | "first_question"
  | "confirm_change"
  | "upgrade_click"
  | "public_health_check";

type Props = Record<string, string | number | boolean>;
type PlausibleFn = ((event: string, options?: { props?: Props }) => void) & { q?: unknown[] };

declare global {
  interface Window {
    plausible?: PlausibleFn;
  }
}

/** The configured Plausible site domain, or undefined when analytics is off. */
export function plausibleDomain(): string | undefined {
  const domain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN?.trim();
  return domain ? domain : undefined;
}

export function track(event: AnalyticsEvent, props?: Props): void {
  if (typeof window === "undefined" || !plausibleDomain()) return;
  try {
    // Plausible's own queue stub: events fired before its script loads are replayed.
    if (!window.plausible) {
      const queued: PlausibleFn = (...args: unknown[]) => {
        (queued.q ??= []).push(args);
      };
      window.plausible = queued;
    }
    window.plausible(event, props ? { props } : undefined);
  } catch {
    // Analytics must never break the product.
  }
}
