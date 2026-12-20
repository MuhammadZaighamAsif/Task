/**
 * Who counts as an admin. The list comes from the ADMIN_EMAILS environment variable (comma separated),
 * so granting or removing access is a deploy-time decision that no database row or user action can change.
 * An empty list means nobody is an admin: the admin area fails closed.
 */

export function parseAdminEmails(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(/[,;\s]+/)
        .map((email) => email.trim().toLowerCase())
        .filter((email) => email.includes("@")),
    ),
  ];
}

export function isAdminEmail(email: string | null | undefined, admins: readonly string[]): boolean {
  if (!email) return false;
  return admins.includes(email.trim().toLowerCase());
}

/**
 * The plan someone gets: what they have paid for, except that an admin always has every Pro feature.
 * The admin is the person running the product, so they should never hit a limit or a paywall while testing it.
 */
export function effectivePlan(
  storedPlan: "free" | "pro",
  email: string | null | undefined,
  admins: readonly string[],
  isGuest: boolean,
): "free" | "pro" {
  return !isGuest && isAdminEmail(email, admins) ? "pro" : storedPlan;
}
