/**
 * A tiny Resend client over `fetch` (https://resend.com/docs/api-reference/emails/send-email).
 * Dormant unless RESEND_API_KEY and EMAIL_FROM are both set. The key is only ever
 * sent to Resend and never logged or returned.
 */

const RESEND_URL = "https://api.resend.com/emails";

export type EmailConfig = { apiKey: string; from: string };

function read(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

/** The email settings, or null when email is not configured. */
export function getEmailConfig(): EmailConfig | null {
  const apiKey = read("RESEND_API_KEY");
  const from = read("EMAIL_FROM");
  return apiKey && from ? { apiKey, from } : null;
}

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, e.g. List-Unsubscribe. */
  headers?: Record<string, string>;
};

export type SendResult = { ok: true; id: string | null } | { ok: false; error: string };

type FetchLike = (input: string, init: RequestInit) => Promise<Pick<Response, "ok" | "status" | "json">>;

/** Send one email. Never throws: network and API failures come back as `{ ok: false }` with a safe message. */
export async function sendEmail(
  config: EmailConfig,
  message: EmailMessage,
  fetchImpl: FetchLike = fetch,
): Promise<SendResult> {
  let response: Awaited<ReturnType<FetchLike>>;
  try {
    response = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: config.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.headers ? { headers: message.headers } : {}),
      }),
    });
  } catch {
    return { ok: false, error: "Could not reach the email service." };
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    return { ok: false, error: `The email service answered ${response.status}.` };
  }
  const id = body && typeof body === "object" && typeof (body as { id?: unknown }).id === "string" ? (body as { id: string }).id : null;
  return { ok: true, id };
}
