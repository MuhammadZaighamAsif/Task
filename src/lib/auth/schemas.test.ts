import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  emailSchema,
  fieldErrors,
  loginSchema,
  passwordStrength,
  signupSchema,
} from "./schemas";

describe("emailSchema", () => {
  it("trims and accepts valid addresses", () => {
    expect(emailSchema.parse("  a@b.co ")).toBe("a@b.co");
  });
  it("rejects empty and malformed values with friendly messages", () => {
    expect(emailSchema.safeParse("").error?.issues[0]?.message).toBe("Enter your email address.");
    expect(emailSchema.safeParse("nope").error?.issues[0]?.message).toBe("Enter a valid email address.");
  });
});

describe("loginSchema", () => {
  it("requires a password but does not enforce the length rule", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
});

describe("signupSchema", () => {
  const base = { fullName: "", email: "a@b.co", password: "longenough" };
  it("allows an empty name and enforces 8..72 character passwords", () => {
    expect(signupSchema.safeParse(base).success).toBe(true);
    expect(signupSchema.safeParse({ ...base, password: "short" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, password: "x".repeat(73) }).success).toBe(false);
  });
  it("limits the name to 60 characters", () => {
    expect(signupSchema.safeParse({ ...base, fullName: "n".repeat(61) }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, fullName: "n".repeat(60) }).success).toBe(true);
  });
});

describe("changePasswordSchema", () => {
  it("requires matching passwords and reports on the confirm field", () => {
    const bad = changePasswordSchema.safeParse({ password: "longenough", confirmPassword: "different1" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(fieldErrors(bad.error)).toEqual({ confirmPassword: "Passwords don't match." });
    expect(changePasswordSchema.safeParse({ password: "longenough", confirmPassword: "longenough" }).success).toBe(true);
  });
});

describe("fieldErrors", () => {
  it("keeps the first message per field", () => {
    const result = signupSchema.safeParse({ fullName: "", email: "", password: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      expect(errors.email).toBe("Enter your email address.");
      expect(errors.password).toBe("Use at least 8 characters.");
    }
  });
});

describe("passwordStrength", () => {
  it("scores by length and variety", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("abc")).toEqual({ score: 1, label: "Too short" });
    expect(passwordStrength("Tangerine")).toEqual({ score: 2, label: "Fair" });
    expect(passwordStrength("password123")).toEqual({ score: 1, label: "Too common" });
    expect(passwordStrength("correcthorse9").score).toBe(3);
    expect(passwordStrength("Correct-Horse-9!").score).toBe(4);
  });
  it("does not reward repeated characters", () => {
    expect(passwordStrength("aaaaaaaaaaaaaaaa").score).toBe(2);
  });
});
