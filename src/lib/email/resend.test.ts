import { afterEach, describe, expect, it, vi } from "vitest";
import { getEmailConfig, sendEmail } from "./resend";

const config = { apiKey: "re_test_key", from: "SheetPilot <reports@example.com>" };
const message = { to: "owner@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" };

describe("getEmailConfig", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("needs both the key and the sender", () => {
    vi.stubEnv("RESEND_API_KEY", "re_x");
    vi.stubEnv("EMAIL_FROM", "");
    expect(getEmailConfig()).toBeNull();
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "a@b.co");
    expect(getEmailConfig()).toBeNull();
    vi.stubEnv("RESEND_API_KEY", " re_x ");
    expect(getEmailConfig()).toEqual({ apiKey: "re_x", from: "a@b.co" });
  });
});

describe("sendEmail", () => {
  it("posts to Resend with the bearer key and returns the id", async () => {
    const fetchFake = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ id: "email_1" }) }));
    const result = await sendEmail(config, { ...message, headers: { "List-Unsubscribe": "<https://x.test>" } }, fetchFake);
    expect(result).toEqual({ ok: true, id: "email_1" });
    const [url, init] = fetchFake.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test_key");
    expect(JSON.parse(init.body as string)).toMatchObject({
      from: config.from,
      to: ["owner@example.com"],
      subject: "Hi",
      headers: { "List-Unsubscribe": "<https://x.test>" },
    });
  });

  it("reports API and network failures without leaking the key", async () => {
    const rejected = await sendEmail(config, message, async () => ({ ok: false, status: 422, json: async () => ({ message: "bad" }) }));
    expect(rejected).toEqual({ ok: false, error: "The email service answered 422." });
    const offline = await sendEmail(config, message, async () => {
      throw new Error("ECONNRESET re_test_key");
    });
    expect(offline).toEqual({ ok: false, error: "Could not reach the email service." });
    expect(JSON.stringify([rejected, offline])).not.toContain("re_test_key");
  });
});
