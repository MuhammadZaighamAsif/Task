import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { siteConfig } from "@/config/site";

const HALF = Math.ceil(siteConfig.faq.length / 2);
const COLUMNS = [siteConfig.faq.slice(0, HALF), siteConfig.faq.slice(HALF)];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="sp-page scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-6xl sp-frame px-4 sm:px-6">
        <SectionHeading
          id="faq-heading"
          eyebrow="FAQ"
          title="Questions, answered plainly."
          description={
            <>
              Something else? Visit the{" "}
              <Link href="/help" className="font-medium text-foreground underline underline-offset-4">
                help center
              </Link>{" "}
              or email{" "}
              <a href={`mailto:${siteConfig.supportEmail}`} className="font-medium text-foreground underline underline-offset-4">
                {siteConfig.supportEmail}
              </a>
              .
            </>
          }
        />
        {/* Two columns from lg up, so every question is visible in one frame. */}
        <div className="mt-10 grid items-start gap-4 sm:mt-12 lg:grid-cols-2 lg:gap-6">
          {COLUMNS.map((column, index) => (
            <div key={index} className="divide-y divide-border rounded-2xl border sp-tone tone-slate shadow-card">
              {column.map((item) => (
                <details key={item.q} className="group px-4 sm:px-5 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-3 text-left text-[0.9375rem] font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {item.q}
                    <ChevronDown
                      className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="max-w-prose pb-4 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
