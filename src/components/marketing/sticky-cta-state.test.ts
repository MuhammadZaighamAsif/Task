import { describe, expect, it } from "vitest";
import { nextVisibility, shouldShowStickyCta } from "./sticky-cta-state";

describe("shouldShowStickyCta", () => {
  it("is hidden while the hero is visible", () => {
    expect(shouldShowStickyCta({ heroVisible: true, endVisible: false })).toBe(false);
  });
  it("shows once the hero has scrolled away", () => {
    expect(shouldShowStickyCta({ heroVisible: false, endVisible: false })).toBe(true);
  });
  it("hides again near the final call to action or footer", () => {
    expect(shouldShowStickyCta({ heroVisible: false, endVisible: true })).toBe(false);
  });
});

describe("nextVisibility", () => {
  it("sets and updates a target without mutating the input", () => {
    const start = { hero: true };
    const next = nextVisibility(start, "footer", true);
    expect(next).toEqual({ hero: true, footer: true });
    expect(start).toEqual({ hero: true });
    expect(nextVisibility(next, "hero", false)).toEqual({ hero: false, footer: true });
  });
});
