import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { siteConfig } from "@/config/site";

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading
          id="faq-heading"
          eyebrow="FAQ"
          title="Questions, answered plainly"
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
        <div className="mt-10 divide-y divide-border rounded-2xl border border-border bg-card sm:mt-12">
          {siteConfig.faq.map((item) => (
            <details key={item.q} className="group px-4 sm:px-6 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-4 text-left text-base font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {item.q}
                <ChevronDown
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>
              <p className="max-w-prose pb-5 text-base leading-relaxed text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
