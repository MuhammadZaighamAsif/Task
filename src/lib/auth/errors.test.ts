import { describe, expect, it } from "vitest";
import { friendlyAuthError, loginErrorMessage } from "./errors";

describe("friendlyAuthError", () => {
  it("maps bad credentials", () => {
    expect(friendlyAuthError({ message: "Invalid login credentials", code: "invalid_credentials" }, "login").text).toBe(
      "Incorrect email or password.",
    );
  });
  it("suggests signing in when the email exists", () => {
    const e = friendlyAuthError({ message: "User already registered" }, "signup");
    expect(e.suggestLogin).toBe(true);
  });
  it("maps rate limits and never echoes raw messages", () => {
    expect(friendlyAuthError({ code: "over_email_send_rate_limit" }, "forgot").text).toMatch(/Too many attempts/);
    expect(friendlyAuthError({ message: "database exploded: secret" }, "login").text).not.toMatch(/secret/);
  });
  it("falls back per context", () => {
    expect(friendlyAuthError({}, "signup").text).toMatch(/create your account/);
    expect(friendlyAuthError({}, "reset").text).toMatch(/update your password/);
  });
});

describe("loginErrorMessage", () => {
  it("returns null without a code and generic copy for unknown codes", () => {
    expect(loginErrorMessage(undefined)).toBeNull();
    expect(loginErrorMessage("<script>")).toBe("We couldn't sign you in. Please try again.");
    expect(loginErrorMessage("expired")).toMatch(/expired/);
  });
});
