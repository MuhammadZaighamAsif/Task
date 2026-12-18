export type AuthContext = "login" | "signup" | "forgot" | "reset" | "settings";

export type FriendlyError = { text: string; suggestLogin?: boolean };

/**
 * Map a Supabase Auth error to copy that is safe to show. Never echoes the raw
 * message, so internals do not leak into the UI.
 */
export function friendlyAuthError(
  error: { message?: string; code?: string; status?: number },
  context: AuthContext,
): FriendlyError {
  const code = (error.code ?? "").toLowerCase();
  const message = (error.message ?? "").toLowerCase();
  const has = (...needles: string[]) => needles.some((n) => code.includes(n) || message.includes(n));

  if (has("invalid_credentials", "invalid login")) return { text: "Incorrect email or password." };
  if (has("email_not_confirmed", "email not confirmed")) {
    return { text: "Confirm your email first. Check your inbox for the link we sent." };
  }
  if (has("user_already_exists", "email_exists", "already registered", "already been registered")) {
    return { text: "An account with this email already exists.", suggestLogin: true };
  }
  if (has("same_password")) return { text: "Choose a password you haven't used here before." };
  if (has("weak_password", "weak password", "should contain")) {
    return { text: "That password is too easy to guess. Try a longer one with a mix of characters." };
  }
  if (has("over_email_send_rate_limit", "over_request_rate_limit", "rate limit", "too many")) {
    return { text: "Too many attempts. Wait a minute and try again." };
  }
  if (has("signup_disabled", "signups not allowed")) return { text: "Sign-ups are currently closed." };
  if (has("session_not_found", "session_expired", "not authenticated", "auth session missing", "jwt")) {
    return { text: "Your session has expired. Sign in again to continue." };
  }
  if (has("failed to fetch", "network", "fetch failed")) {
    return { text: "We couldn't reach the server. Check your connection and try again." };
  }

  switch (context) {
    case "login":
      return { text: "We couldn't sign you in. Please try again." };
    case "signup":
      return { text: "We couldn't create your account. Please try again." };
    case "forgot":
      return { text: "We couldn't send the reset link. Please try again." };
    case "reset":
      return { text: "We couldn't update your password. Please try again." };
    case "settings":
      return { text: "Something went wrong. Please try again." };
  }
}

const CALLBACK_ERRORS: Record<string, string> = {
  callback: "That link is invalid or has expired. Request a new one and try again.",
  expired: "That link has expired. Request a new one and try again.",
  confirmation: "We couldn't confirm your email. The link may have expired. Try signing in or request a new link.",
  access_denied: "That link is invalid or has expired. Request a new one and try again.",
};

/** Friendly copy for the `?error=` code on /login. Unknown codes get a generic message. */
export function loginErrorMessage(code: string | string[] | undefined): string | null {
  const value = Array.isArray(code) ? code[0] : code;
  if (!value) return null;
  return CALLBACK_ERRORS[value] ?? "We couldn't sign you in. Please try again.";
}
