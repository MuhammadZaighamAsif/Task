import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { publicEnv } from "@/lib/env";
import { PRICING } from "@/lib/plans";

/**
 * Everything search engines and link previews read lives here, so the sitemap, robots file, page
 * metadata and structured data cannot drift apart. Set NEXT_PUBLIC_APP_URL to the production
 * address: every absolute URL below (canonicals, sitemap, share images) is built from it.
 */

/** The site's origin without a trailing slash. */
export function siteUrl(): string {
  return publicEnv.appUrl.replace(/\/+$/, "");
}

export function absoluteUrl(path = "/"): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Pages that belong in the sitemap. Signed-in and sign-in pages are deliberately absent: they are noindex. */
export const PUBLIC_ROUTES: readonly { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/pricing", priority: 0.9, changeFrequency: "monthly" },
  { path: "/health-check", priority: 0.9, changeFrequency: "monthly" },
  { path: "/help", priority: 0.7, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
];

/** Paths crawlers should stay out of: private, transactional or machine-only. */
export const PRIVATE_PATHS: readonly string[] = [
  "/dashboard",
  "/admin",
  "/api/",
  "/s/",
  "/auth/",
  "/checkout",
  "/billing/",
  "/reset-password",
  "/forgot-password",
];

/** Crawlers must not index a page, but may follow its links (sign-in screens, app pages). */
export const NO_INDEX: Metadata["robots"] = { index: false, follow: false };

/**
 * Metadata for a public page: a canonical address plus matching Open Graph and Twitter cards.
 * A page's own `openGraph` replaces the layout's, so each page spells out what it needs here.
 * The share image comes from `app/opengraph-image.tsx` unless `image` is given.
 */
export function pageMetadata({
  title,
  description,
  path,
}: {
  /** Page title without the site name (the layout's template adds it). */
  title: string;
  description: string;
  path: string;
}): Metadata {
  const full = `${title} · ${siteConfig.name}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: siteConfig.name, title: full, description, url: path },
    twitter: { card: "summary_large_image", title: full, description },
  };
}

type JsonLd = Record<string, unknown>;

/** The product, the company and the website as one linked graph for the home page. */
export function siteStructuredData(): JsonLd {
  const origin = siteUrl();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${origin}/#organization`,
        name: siteConfig.company,
        url: origin,
        logo: absoluteUrl("/icon.svg"),
        email: siteConfig.supportEmail,
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        url: origin,
        name: siteConfig.name,
        description: siteConfig.description,
        publisher: { "@id": `${origin}/#organization` },
        inLanguage: "en",
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${origin}/#app`,
        name: siteConfig.name,
        description: siteConfig.description,
        url: origin,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        publisher: { "@id": `${origin}/#organization` },
        // Deliberately no ratings or review counts: only real, checkable facts belong here.
        offers: [
          { "@type": "Offer", name: siteConfig.plans.free.name, price: "0", priceCurrency: "USD" },
          { "@type": "Offer", name: siteConfig.plans.pro.name, price: String(PRICING.monthly.amount), priceCurrency: "USD" },
        ],
      },
    ],
  };
}

/** FAQ markup built from the same list the page shows, so the two always match. */
export function faqStructuredData(items: readonly { q: string; a: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

/** JSON for a `<script type="application/ld+json">`. `<` is escaped so page text can never close the tag. */
export function jsonLdString(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
