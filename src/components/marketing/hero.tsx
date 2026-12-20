import Link from "next/link";
import { ArrowRight, Check, Stethoscope } from "lucide-react";
import { AnswerCard } from "@/components/marketing/answer-card";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

const PROOF_POINTS = ["Free plan, no card", "Preview every change", "Undo in one click"];

/**
 * The first frame: the promise (two-tone headline), one sentence of how, the two ways in, and a live example beside it.
 * On large screens it fills the first screen below the header and nothing in it needs a scroll.
 * `id="hero"` is observed by the mobile sticky call-to-action bar.
 */
export function Hero() {
  const { hero } = siteConfig;
  const [lead, ...rest] = hero.lines;
  return (
    <section id="hero" className="sp-page relative isolate overflow-hidden border-b border-border">
      {/* Decorative: a soft accent tint at the top, from the theme's primary colour. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(56rem_24rem_at_30%_-4rem,color-mix(in_oklch,var(--primary)_10%,transparent),transparent)]"
      />
      <div className="mx-auto flex w-full max-w-6xl items-center px-4 py-12 sm:px-6 sm:py-16 lg:min-h-[calc(100svh-3.5rem)] lg:py-12">
        <div className="grid w-full items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <Link
              href="/#features"
              className="group inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-card py-1 pr-3 pl-1 text-xs font-medium text-foreground outline-none hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            >
              <span className="rounded-full bg-primary px-2 py-0.5 text-[0.6875rem] font-semibold text-primary-foreground">
                New
              </span>
              <span className="truncate">Charts, alerts and share links</span>
              <ArrowRight
                className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </Link>
            <p className="mt-6 text-sm font-medium text-primary">{hero.eyebrow}</p>
            <h1 className="mt-3 text-[2.5rem] leading-[1.06] font-semibold tracking-tight text-balance text-foreground sm:text-[3.25rem]">
              {lead}
              {rest.length ? <span className="text-muted-foreground"> {rest.join(" ")}</span> : null}
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground">{hero.subhead}</p>
            <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <Link href="/signup" className={cn(buttonVariants({ size: "lg" }), "h-12 px-7 text-base")}>
                Try it free
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/health-check"
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 bg-card px-5 text-base")}
              >
                <Stethoscope className="size-4" aria-hidden="true" />
                Check a sheet, no sign-up
              </Link>
            </div>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
              {PROOF_POINTS.map((point) => (
                <li key={point} className="inline-flex items-center gap-1.5">
                  <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <AnswerCard />
        </div>
      </div>
    </section>
  );
}
