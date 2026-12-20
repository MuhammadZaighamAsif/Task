import Link from "next/link";
import { ArrowRight, Check, Sparkles, Stethoscope } from "lucide-react";
import { ProductPreview } from "@/components/marketing/product-preview";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

const PROOF_POINTS = ["Totals calculated by code, not guessed", "Preview every change", "Undo in one click"];

/** `id="hero"` is observed by the mobile sticky call-to-action bar. */
export function Hero() {
  return (
    <section id="hero" className="relative isolate overflow-hidden border-b border-border">
      {/* Decorative backdrop: a soft accent glow and a faded grid, both from theme tokens. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_26rem_at_50%_-6rem,color-mix(in_oklch,var(--primary)_16%,transparent),transparent)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-50 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]"
      />
      <div className="mx-auto w-full max-w-6xl px-4 pt-12 pb-12 sm:px-6 sm:pt-20 sm:pb-20">
        <div className="mx-auto max-w-3xl text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-medium text-balance text-muted-foreground backdrop-blur sm:text-sm">
              <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              <span>For {siteConfig.audience}</span>
            </p>
            <Link
              href="/#features"
              className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-foreground outline-none backdrop-blur hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            >
              <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>New: charts, alerts and share links</span>
              <ArrowRight
                className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </Link>
          </div>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance text-foreground sm:mt-6 sm:text-5xl lg:text-6xl">
            {siteConfig.tagline}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-pretty text-muted-foreground sm:mt-6 sm:text-xl">
            {siteConfig.description}
          </p>
          <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:mt-9 sm:flex-row sm:items-center">
            <Link
              href="/signup"
              className={cn(buttonVariants({ size: "lg" }), "h-12 px-6 text-base sm:h-11")}
            >
              Get started free
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/health-check"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 px-6 text-base sm:h-11")}
            >
              <Stethoscope className="size-4" aria-hidden="true" />
              Check your sheet&apos;s health, free
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            No credit card needed. Your data stays private to your account, and you can export it whenever you like.
          </p>
          <ul className="mx-auto mt-6 flex max-w-xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-foreground/80">
            {PROOF_POINTS.map((point) => (
              <li key={point} className="inline-flex items-center gap-1.5">
                <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-12 sm:mt-16">
          <ProductPreview />
        </div>
      </div>
    </section>
  );
}
