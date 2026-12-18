import type { Metadata } from "next";
import { Suspense } from "react";
import { Comparison } from "@/components/marketing/comparison";
import { CtaBand } from "@/components/marketing/cta-band";
import { Faq } from "@/components/marketing/faq";
import { Features } from "@/components/marketing/features";
import { Hero } from "@/components/marketing/hero";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { PricingTeaser } from "@/components/marketing/pricing-teaser";
import { StickyCta } from "@/components/marketing/sticky-cta";
import { Trust } from "@/components/marketing/trust";
import { UseCases } from "@/components/marketing/use-cases";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { siteConfig } from "@/config/site";
import { getViewer } from "@/lib/entitlements";
import { publicEnv } from "@/lib/env";
import { PRICING } from "@/lib/plans";

const title = `${siteConfig.name}: ${siteConfig.tagline}`;

export const metadata: Metadata = {
  title: { absolute: title },
  description: siteConfig.description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title,
    description: siteConfig.description,
    url: "/",
  },
  twitter: {
    card: "summary",
    title,
    description: siteConfig.description,
  },
};

/** Structured data for search engines. Deliberately has no ratings or review counts. */
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  description: siteConfig.description,
  url: publicEnv.appUrl,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  offers: [
    { "@type": "Offer", name: siteConfig.plans.free.name, price: "0", priceCurrency: "USD" },
    { "@type": "Offer", name: siteConfig.plans.pro.name, price: String(PRICING.monthly.amount), priceCurrency: "USD" },
  ],
};

/** The sign-up bar is only for visitors: signed-in users never see it. */
async function StickySignupBar() {
  try {
    // Shares the header's lookup for this request, so it adds no extra calls.
    const viewer = await getViewer();
    if (viewer && !viewer.isGuest) return null;
  } catch {
    // Treat an unreachable auth backend as signed out.
  }
  return <StickyCta />;
}

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <Hero />
        <Comparison />
        <HowItWorks />
        <Features />
        <Trust />
        <UseCases />
        <PricingTeaser />
        <Faq />
        <CtaBand />
      </main>
      <SiteFooter />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Suspense fallback={null}>
        <StickySignupBar />
      </Suspense>
    </>
  );
}
