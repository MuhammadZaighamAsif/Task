import { describe, expect, it } from "vitest";
import { isAuthorizedCron } from "./cron-auth";

describe("isAuthorizedCron", () => {
  it("accepts the exact bearer secret", () => {
    expect(isAuthorizedCron("Bearer s3cret-value", "s3cret-value")).toBe(true);
  });

  it("rejects a wrong secret, including one that differs only in length or case", () => {
    expect(isAuthorizedCron("Bearer s3cret-valu", "s3cret-value")).toBe(false);
    expect(isAuthorizedCron("Bearer s3cret-value!", "s3cret-value")).toBe(false);
    expect(isAuthorizedCron("Bearer S3CRET-VALUE", "s3cret-value")).toBe(false);
  });

  it("fails closed when the secret is unset or empty, even for an empty bearer", () => {
    expect(isAuthorizedCron("Bearer anything", undefined)).toBe(false);
    expect(isAuthorizedCron("Bearer anything", null)).toBe(false);
    expect(isAuthorizedCron("Bearer ", "")).toBe(false);
    expect(isAuthorizedCron("Bearer undefined", undefined)).toBe(false);
  });

  it("rejects a missing or malformed header", () => {
    expect(isAuthorizedCron(null, "s3cret")).toBe(false);
    expect(isAuthorizedCron(undefined, "s3cret")).toBe(false);
    expect(isAuthorizedCron("s3cret", "s3cret")).toBe(false);
    expect(isAuthorizedCron("Basic s3cret", "s3cret")).toBe(false);
  });
});
