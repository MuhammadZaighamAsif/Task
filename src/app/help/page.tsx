import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Clock, Mail } from "lucide-react";
import { HelpCenter } from "@/components/help/help-center";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const metadata: Metadata = pageMetadata({
  title: "Help center",
  description: `Answers to common questions about ${siteConfig.name}, or contact our support team.`,
  path: "/help",
});

const QUICK_LINKS = [
  { label: "Pricing", href: "/pricing", hint: "Compare plans" },
  { label: "Free health check", href: "/health-check", hint: "Score a file, no sign-up" },
  { label: "Privacy policy", href: "/privacy", hint: "How your data is handled" },
  { label: "Dashboard", href: "/dashboard", hint: "Go to your workspace" },
] as const;

export default function HelpPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <section className="border-b border-border bg-muted/30">
          <div className="mx-auto w-full max-w-6xl px-4 pt-10 pb-8 text-center sm:px-6 sm:pt-16 sm:pb-12">
            <h1 className="text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
              How can we help?
            </h1>
            <p className="mx-auto mt-3 max-w-prose text-base text-pretty text-muted-foreground sm:text-lg">
              Search the answers below, or browse by topic. If you cannot find what you need, we are one email away.
            </p>
          </div>
        </section>

        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
          <HelpCenter />

          <section
            aria-labelledby="contact-heading"
            className="mx-auto mt-14 grid max-w-3xl gap-4 sm:mt-16 md:grid-cols-[3fr_2fr]"
          >
            <div className="rounded-xl border border-border bg-card p-6">
              <h2 id="contact-heading" className="text-xl font-semibold tracking-tight text-foreground">
                Contact support
              </h2>
              <p className="mt-2 max-w-prose text-base text-muted-foreground">
                Can&apos;t find what you need? Write to us and we&apos;ll help.
              </p>
              <p className="mt-3 flex items-start gap-2 text-base text-foreground">
                <Clock className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                Include the page you were on and what you expected to happen, so we can help faster.
              </p>
              <a
                href={`mailto:${siteConfig.supportEmail}`}
                className={cn(buttonVariants(), "mt-5 h-11 w-full px-4 text-base sm:w-auto")}
              >
                <Mail aria-hidden="true" />
                Email {siteConfig.supportEmail}
              </a>
            </div>

            <nav aria-label="Quick links" className="rounded-xl border border-border bg-card p-2">
              <h2 className="px-4 pt-3 pb-1 text-sm font-medium text-muted-foreground">Quick links</h2>
              <ul>
                {QUICK_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="flex min-h-14 items-center justify-between gap-3 rounded-lg px-4 py-2 text-base font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span>
                        {link.label}
                        <span className="block text-sm font-normal text-muted-foreground">{link.hint}</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
