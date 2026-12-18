import { describe, expect, it } from "vitest";
import { buildCrumbs, datasetSlugFromPath, findActiveItem, groupNavItems, isActivePath } from "./nav";

const items = [
  { label: "Overview", href: "/dashboard", icon: "LayoutDashboard", group: "Workspace" },
  { label: "My data", href: "/dashboard/data", icon: "Table2", group: "Workspace" },
  { label: "Billing", href: "/dashboard/billing", icon: "CreditCard", group: "Account" },
  { label: "Settings", href: "/dashboard/settings", icon: "Settings", group: "Account" },
] as const;

describe("isActivePath", () => {
  it("matches Overview only on the exact path", () => {
    expect(isActivePath("/dashboard", "/dashboard")).toBe(true);
    expect(isActivePath("/dashboard/", "/dashboard")).toBe(true);
    expect(isActivePath("/dashboard/billing", "/dashboard")).toBe(false);
  });

  it("matches sub-routes of other items", () => {
    expect(isActivePath("/dashboard/billing", "/dashboard/billing")).toBe(true);
    expect(isActivePath("/dashboard/settings/security", "/dashboard/settings")).toBe(true);
    expect(isActivePath("/dashboard/settingsx", "/dashboard/settings")).toBe(false);
  });
});

describe("findActiveItem", () => {
  it("returns the matching item", () => {
    expect(findActiveItem("/dashboard", items)?.label).toBe("Overview");
    expect(findActiveItem("/dashboard/billing", items)?.label).toBe("Billing");
    expect(findActiveItem("/dashboard/settings/x", items)?.label).toBe("Settings");
  });

  it("returns undefined for unknown paths", () => {
    expect(findActiveItem("/dashboard/unknown", items)).toBeUndefined();
  });
});

describe("groupNavItems", () => {
  it("groups items by section in first-seen order", () => {
    const groups = groupNavItems(items);
    expect(groups.map((g) => g.label)).toEqual(["Workspace", "Account"]);
    expect(groups[0]?.items.map((i) => i.label)).toEqual(["Overview", "My data"]);
    expect(groups[1]?.items.map((i) => i.label)).toEqual(["Billing", "Settings"]);
  });

  it("keeps items without a group in one unlabelled section", () => {
    const groups = groupNavItems([
      { label: "A", href: "/a", icon: "x" },
      { label: "B", href: "/b", icon: "x", group: "More" },
      { label: "C", href: "/c", icon: "x" },
    ]);
    expect(groups.map((g) => [g.label, g.items.length])).toEqual([
      [null, 2],
      ["More", 1],
    ]);
  });
});

describe("datasetSlugFromPath", () => {
  it("reads the slug of a spreadsheet page", () => {
    expect(datasetSlugFromPath("/dashboard/data/customers")).toBe("customers");
    expect(datasetSlugFromPath("/dashboard/data/customers/")).toBe("customers");
    expect(datasetSlugFromPath("/dashboard/data/caf%C3%A9")).toBe("café");
  });

  it("is null elsewhere", () => {
    expect(datasetSlugFromPath("/dashboard/data")).toBeNull();
    expect(datasetSlugFromPath("/dashboard/data/a/b")).toBeNull();
    expect(datasetSlugFromPath("/dashboard/billing")).toBeNull();
    expect(datasetSlugFromPath("/dashboard/database/x")).toBeNull();
  });
});

describe("buildCrumbs", () => {
  it("is the nav label on top-level pages", () => {
    expect(buildCrumbs("/dashboard", items)).toEqual([{ label: "Overview" }]);
    expect(buildCrumbs("/dashboard/settings", items)).toEqual([{ label: "Settings" }]);
  });

  it("shows the spreadsheet name under My data", () => {
    expect(buildCrumbs("/dashboard/data/q3-sales", items, "Q3 sales")).toEqual([
      { label: "My data", href: "/dashboard/data" },
      { label: "Q3 sales" },
    ]);
  });

  it("falls back while the name is unknown", () => {
    expect(buildCrumbs("/dashboard/data/q3-sales", items, null)[1]).toEqual({ label: "Spreadsheet" });
    expect(buildCrumbs("/dashboard/data/q3-sales", items, "  ")[1]).toEqual({ label: "Spreadsheet" });
    expect(buildCrumbs("/dashboard/nope", items)).toEqual([{ label: "Dashboard" }]);
  });
});
