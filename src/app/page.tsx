import type { Metadata } from "next";
import { Suspense } from "react";
import { SignedOutToast } from "@/components/auth/signed-out-toast";
import { Comparison } from "@/components/marketing/comparison";
import { ChangesShowcase } from "@/components/marketing/changes-showcase";
import { CtaBand } from "@/components/marketing/cta-band";
import { Faq } from "@/components/marketing/faq";
import { Features } from "@/components/marketing/features";
import { Hero } from "@/components/marketing/hero";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { PricingTeaser } from "@/components/marketing/pricing-teaser";
import { BusinessMarquee } from "@/components/marketing/business-marquee";
import { StickyCta } from "@/components/marketing/sticky-cta";
import { Trust } from "@/components/marketing/trust";
import { UseCases } from "@/components/marketing/use-cases";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { siteConfig } from "@/config/site";
import { faqStructuredData, jsonLdString, siteStructuredData } from "@/lib/seo";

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
    card: "summary_large_image",
    title,
    description: siteConfig.description,
  },
};

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <Hero />
        <BusinessMarquee />
        <ChangesShowcase />
        <Features />
        <Comparison />
        <HowItWorks />
        <Trust />
        <UseCases />
        <PricingTeaser />
        <Faq />
        <CtaBand />
      </main>
      <SiteFooter />
      {/* Structured data for search engines: the company, site and product (no ratings), plus the FAQ shown on the page. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(siteStructuredData()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(faqStructuredData(siteConfig.faq)) }} />
      <Suspense fallback={null}>
        <StickyCta />
        <SignedOutToast />
      </Suspense>
    </>
  );
}
