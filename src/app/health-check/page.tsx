import type { Metadata } from "next";
import Link from "next/link";
import { Copy, Eraser, LineChart, ListChecks, ShieldCheck, Space } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { absoluteUrl, jsonLdString, pageMetadata } from "@/lib/seo";
import { HealthChecker } from "./health-checker";

const title = "Free spreadsheet health check";
const description =
  "Drop in an Excel or CSV file and get a free data quality score in seconds: duplicates, missing values, wrong formats, typos and extra spaces. No sign-up needed.";

export const metadata: Metadata = pageMetadata({ title, description, path: "/health-check" });

/** The checker is a free tool in its own right, so it gets its own structured data. */
const toolJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: title,
  description,
  url: absoluteUrl("/health-check"),
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

const CHECKS = [
  { icon: Copy, title: "Duplicates", text: "Rows that appear twice, and people who share the same email or phone number." },
  { icon: Eraser, title: "Missing values", text: "Blank cells in columns where almost every other row is filled in." },
  { icon: ListChecks, title: "Wrong formats", text: "Emails, dates, phone numbers and amounts that don't look right, and categories spelled several ways." },
  { icon: Space, title: "Extra spaces", text: "Invisible leading and trailing spaces that break searches and lookups." },
  { icon: LineChart, title: "Unusual numbers", text: "Values far outside the normal range, often a typo with an extra zero." },
];

export default function HealthCheckPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <section className="mx-auto w-full max-w-3xl px-4 pt-12 pb-10 sm:px-6 sm:pt-20">
          <div className="text-center">
            <p className="text-sm font-medium text-primary">Free, no sign-up</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
              How healthy is your spreadsheet?
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-base text-pretty text-muted-foreground sm:text-lg">
              Drop in an Excel or CSV file and get a health score in seconds, with the duplicates, gaps and typos that
              are hiding in it.
            </p>
          </div>
          <div className="mt-8 sm:mt-10">
            <HealthChecker />
          </div>
        </section>

        <section aria-labelledby="checks-heading" className="border-t border-border bg-muted/30">
          <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
            <h2 id="checks-heading" className="text-xl font-semibold tracking-tight text-foreground">
              What the check looks for
            </h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2">
              {CHECKS.map(({ icon: Icon, title: name, text }) => (
                <li key={name} className="flex gap-3 rounded-xl border border-border bg-card p-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="privacy-heading" className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
          <div className="flex gap-3">
            <ShieldCheck aria-hidden="true" className="mt-1 size-5 shrink-0 text-primary" />
            <div>
              <h2 id="privacy-heading" className="text-xl font-semibold tracking-tight text-foreground">
                What happens to your file
              </h2>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                Your file is read in memory on our server, checked with fixed rules, and discarded when the result is
                sent back. It is not saved, not sent to any AI, and this page sets no cookies. Only the first 2,000 rows
                of the first sheet are checked, and results show just a few shortened examples. Read the{" "}
                <Link href="/privacy" className="text-foreground underline underline-offset-4">
                  privacy policy
                </Link>{" "}
                for the details.
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(toolJsonLd) }} />
    </>
  );
}
