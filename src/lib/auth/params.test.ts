import { describe, expect, it } from "vitest";
import { authDestination, parseAuthParams } from "./params";

describe("parseAuthParams", () => {
  it("validates next and normalises plan/interval", () => {
    expect(parseAuthParams({ next: "//evil.com", plan: "pro", interval: "yearly" })).toEqual({
      next: null,
      upgrade: false,
      plan: "pro",
      interval: "year",
    });
  });
  it("ignores interval without a plan and unknown plans", () => {
    expect(parseAuthParams({ interval: "month" }).interval).toBeNull();
    expect(parseAuthParams({ plan: "enterprise" }).plan).toBeNull();
  });
  it("reads upgrade=1", () => {
    expect(parseAuthParams({ upgrade: "1" }).upgrade).toBe(true);
  });
});

describe("authDestination", () => {
  it("prefers next, then the checkout for a plan, then the dashboard", () => {
    expect(authDestination({ next: "/x", plan: "pro", interval: "year" })).toBe("/x");
    expect(authDestination({ next: null, plan: "pro", interval: "year" })).toBe("/checkout?plan=pro&interval=year");
    expect(authDestination({ next: null, plan: "pro", interval: null })).toBe("/checkout?plan=pro");
    expect(authDestination({ next: null, plan: null, interval: null })).toBe("/dashboard");
  });
});
