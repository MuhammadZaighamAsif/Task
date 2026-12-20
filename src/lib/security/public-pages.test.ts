import { describe, expect, it } from "vitest";
import { isPublicPage } from "./public-pages";

describe("isPublicPage", () => {
  it("is true for the marketing pages, with or without a trailing slash", () => {
    for (const path of ["/", "/pricing", "/pricing/", "/help", "/privacy", "/terms", "/health-check"]) expect(isPublicPage(path)).toBe(true);
  });
  it("is true for the generated crawler and share-image files", () => {
    for (const path of ["/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/opengraph-image", "/twitter-image"]) expect(isPublicPage(path)).toBe(true);
  });
  it("is false for the app, auth and API routes", () => {
    for (const path of ["/dashboard", "/dashboard/data", "/login", "/signup", "/api/datasets", "/auth/callback", "/billing/return", "/pricingx"]) {
      expect(isPublicPage(path)).toBe(false);
    }
  });
});
