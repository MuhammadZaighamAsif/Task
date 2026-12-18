import { describe, expect, it } from "vitest";
import { recentStaleKey, staleKeySlug, usageMeter } from "./sidebar-model";

describe("usageMeter", () => {
  it("computes percent and remaining", () => {
    expect(usageMeter(3, 15)).toEqual({ percent: 20, level: "ok", remaining: 12 });
  });

  it("warns from 80 percent and is full at the limit", () => {
    expect(usageMeter(12, 15).level).toBe("warn");
    expect(usageMeter(15, 15)).toEqual({ percent: 100, level: "full", remaining: 0 });
    expect(usageMeter(20, 15)).toEqual({ percent: 100, level: "full", remaining: 0 });
  });

  it("copes with a zero or odd limit", () => {
    expect(usageMeter(0, 0)).toEqual({ percent: 0, level: "ok", remaining: 0 });
    expect(usageMeter(-2, 10).percent).toBe(0);
  });
});

describe("recentStaleKey", () => {
  const recent = [
    { slug: "customers", name: "Customers" },
    { slug: "orders", name: "Orders" },
  ];

  it("is fresh away from a spreadsheet page", () => {
    expect(recentStaleKey("/dashboard", recent, null)).toBeNull();
    expect(recentStaleKey("/dashboard/data", recent, null)).toBeNull();
  });

  it("is fresh when the open spreadsheet is listed under the same name", () => {
    expect(recentStaleKey("/dashboard/data/orders", recent, null)).toBeNull();
    expect(recentStaleKey("/dashboard/data/orders", recent, " Orders ")).toBeNull();
  });

  it("is stale when the open spreadsheet is not listed", () => {
    const key = recentStaleKey("/dashboard/data/new-one", recent, "New one");
    expect(key).not.toBeNull();
    expect(staleKeySlug(key as string)).toBe("new-one");
  });

  it("is stale when the open spreadsheet was renamed", () => {
    const a = recentStaleKey("/dashboard/data/orders", recent, "Orders 2025");
    const b = recentStaleKey("/dashboard/data/orders", recent, "Orders 2026");
    expect(a).not.toBeNull();
    expect(a).not.toBe(b);
  });
});
