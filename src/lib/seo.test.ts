import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { PRIVATE_PATHS, PUBLIC_ROUTES, absoluteUrl, faqStructuredData, jsonLdString, pageMetadata, siteStructuredData } from "./seo";

describe("seo", () => {
  it("builds absolute URLs from the app address", () => {
    expect(absoluteUrl("/pricing")).toMatch(/^https?:\/\/[^/]+\/pricing$/);
    expect(absoluteUrl("pricing")).toBe(absoluteUrl("/pricing"));
    expect(absoluteUrl("/")).not.toMatch(/\/\/$/);
  });

  it("lists every public page in the sitemap and no private one", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toHaveLength(PUBLIC_ROUTES.length);
    for (const path of PRIVATE_PATHS) expect(urls.some((url) => new URL(url).pathname.startsWith(path))).toBe(false);
  });

  it("never lists a page that is also blocked in robots.txt", () => {
    const rules = robots().rules;
    const disallowed = (Array.isArray(rules) ? rules[0] : rules).disallow as string[];
    for (const { path } of PUBLIC_ROUTES) expect(disallowed.some((blocked) => path.startsWith(blocked))).toBe(false);
  });

  it("points robots.txt at the sitemap", () => {
    expect(robots().sitemap).toBe(absoluteUrl("/sitemap.xml"));
  });

  it("gives a page a canonical address and matching cards", () => {
    const meta = pageMetadata({ title: "Pricing", description: "Plans.", path: "/pricing" });
    expect(meta.alternates?.canonical).toBe("/pricing");
    expect(meta.openGraph?.url).toBe("/pricing");
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("describes the company, site and product without ratings", () => {
    const text = JSON.stringify(siteStructuredData());
    for (const type of ["Organization", "WebSite", "SoftwareApplication"]) expect(text).toContain(`"@type":"${type}"`);
    expect(text).not.toMatch(/aggregateRating|reviewCount|ratingValue/);
  });

  it("builds FAQ markup from the same list and keeps page text from closing the script tag", () => {
    const data = faqStructuredData([{ q: "Is it </script> safe?", a: "Yes." }]);
    expect(JSON.stringify(data)).toContain("FAQPage");
    expect(jsonLdString(data)).not.toContain("</script>");
  });
});
