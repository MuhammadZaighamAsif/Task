import { describe, expect, it } from "vitest";
import { isActiveHref } from "./nav-active";

describe("isActiveHref", () => {
  it("matches the exact path and its children", () => {
    expect(isActiveHref("/pricing", "/pricing")).toBe(true);
    expect(isActiveHref("/help/billing", "/help")).toBe(true);
  });

  it("does not match a different path that shares a prefix", () => {
    expect(isActiveHref("/pricing-faq", "/pricing")).toBe(false);
    expect(isActiveHref("/health-check", "/help")).toBe(false);
  });

  it("never marks in-page hash links as current", () => {
    expect(isActiveHref("/", "/#features")).toBe(false);
  });

  it("only matches the root link on the home page", () => {
    expect(isActiveHref("/", "/")).toBe(true);
    expect(isActiveHref("/pricing", "/")).toBe(false);
  });

  it("is false when the pathname is unknown", () => {
    expect(isActiveHref(null, "/pricing")).toBe(false);
  });
});
