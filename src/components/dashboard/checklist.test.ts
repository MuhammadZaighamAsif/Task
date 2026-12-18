import { describe, expect, it } from "vitest";
import { siteConfig } from "@/config/site";
import { buildChecklist, isAllSet, nextStep } from "./checklist";

describe("buildChecklist", () => {
  it("counts only the account step for a brand new free user", () => {
    const c = buildChecklist({ displayName: null, plan: "free", hasUsage: false });
    expect(c.total).toBe(4);
    expect(c.completed).toBe(1);
    expect(c.items.map((i) => i.done)).toEqual([true, false, false, false]);
  });

  it("marks the profile done when a display name is set", () => {
    const c = buildChecklist({ displayName: "Ada", plan: "free", hasUsage: false });
    expect(c.items.find((i) => i.id === "profile")?.done).toBe(true);
    expect(c.completed).toBe(2);
  });

  it("ignores blank display names", () => {
    const c = buildChecklist({ displayName: "   ", plan: "free", hasUsage: false });
    expect(c.items.find((i) => i.id === "profile")?.done).toBe(false);
  });

  it("completes everything for a pro user with usage and a name", () => {
    const c = buildChecklist({ displayName: "Ada", plan: "pro", hasUsage: true });
    expect(c.completed).toBe(4);
    expect(c.items.every((i) => i.done)).toBe(true);
  });

  it("points the first-request step at the configured primary action", () => {
    const c = buildChecklist({ displayName: null, plan: "free", hasUsage: false });
    const step = c.items.find((i) => i.id === "first-request");
    expect(step?.href).toBe(siteConfig.primaryAction.href);
    expect(step?.cta).toBe(siteConfig.primaryAction.label);
    expect(step?.description).toBe(siteConfig.primaryAction.description);
    expect(c.items.some((i) => i.href === "#")).toBe(false);
  });
});

describe("nextStep", () => {
  it("is the primary action for a new user", () => {
    const c = buildChecklist({ displayName: null, plan: "free", hasUsage: false });
    expect(nextStep(c)?.id).toBe("first-request");
  });

  it("moves on to the profile once the product has been tried", () => {
    const c = buildChecklist({ displayName: null, plan: "free", hasUsage: true });
    expect(nextStep(c)?.id).toBe("profile");
  });

  it("skips the optional upgrade step", () => {
    const c = buildChecklist({ displayName: "Ada", plan: "free", hasUsage: true });
    expect(nextStep(c)).toBeUndefined();
  });
});

describe("isAllSet", () => {
  it("is false while a required step is open", () => {
    expect(isAllSet(buildChecklist({ displayName: "Ada", plan: "pro", hasUsage: false }))).toBe(false);
  });

  it("is true for a free user who finished every required step", () => {
    expect(isAllSet(buildChecklist({ displayName: "Ada", plan: "free", hasUsage: true }))).toBe(true);
  });

  it("is true when everything is done", () => {
    expect(isAllSet(buildChecklist({ displayName: "Ada", plan: "pro", hasUsage: true }))).toBe(true);
  });
});
