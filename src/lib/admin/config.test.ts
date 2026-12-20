import { describe, expect, it } from "vitest";
import { isAdminEmail, parseAdminEmails } from "./config";

describe("parseAdminEmails", () => {
  it("splits on commas, semicolons and spaces, lowercases and drops duplicates and junk", () => {
    expect(parseAdminEmails(" Boss@Example.com, ops@example.com;boss@example.com  nonsense ")).toEqual(["boss@example.com", "ops@example.com"]);
  });
  it("is empty when unset or blank, so nobody is an admin", () => {
    expect(parseAdminEmails(undefined)).toEqual([]);
    expect(parseAdminEmails("   ")).toEqual([]);
  });
});

describe("isAdminEmail", () => {
  const admins = ["boss@example.com"];
  it("matches ignoring case and surrounding spaces", () => {
    expect(isAdminEmail(" BOSS@example.com ", admins)).toBe(true);
  });
  it("rejects other, missing or empty-list cases", () => {
    expect(isAdminEmail("someone@example.com", admins)).toBe(false);
    expect(isAdminEmail(null, admins)).toBe(false);
    expect(isAdminEmail("boss@example.com", [])).toBe(false);
  });
});
