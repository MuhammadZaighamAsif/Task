import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, BarChart3, Calculator, Check, Sparkles, Stethoscope, Undo2 } from "lucide-react";
import { ProductPreview } from "@/components/marketing/product-preview";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

const PROOF_POINTS = ["Totals calculated by code, not guessed", "Preview every change", "Undo in one click"];

/** The tagline is two sentences; the second gets the gradient. The heading text itself is unchanged. */
function splitTagline(tagline: string): [string, string] {
  const at = tagline.indexOf(". ");
  return at === -1 ? [tagline, ""] : [tagline.slice(0, at + 1), tagline.slice(at + 2)];
}

/** Small floating proof cards that sit on the preview's corners. Large screens only, so phones never get overlap. */
function FloatingChip({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-10 hidden items-center gap-2.5 rounded-xl border border-border bg-card/95 px-3.5 py-2.5 shadow-float backdrop-blur lg:flex",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** `id="hero"` is observed by the mobile sticky call-to-action bar. */
export function Hero() {
  const [lead, rest] = splitTagline(siteConfig.tagline);
  return (
    <section id="hero" className="relative isolate overflow-hidden border-b border-border">
      {/* Decorative backdrop: two drifting colour glows and a faded grid, all from theme tokens. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="sp-aurora-a absolute -top-40 left-[8%] size-[28rem] rounded-full bg-primary/20 blur-3xl sm:size-[36rem]" />
        <div className="sp-aurora-b absolute -top-24 right-[4%] size-[22rem] rounded-full bg-chart-3/25 blur-3xl sm:size-[30rem]" />
        <div className="absolute inset-0 opacity-50 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 pt-12 pb-12 sm:px-6 sm:pt-20 sm:pb-20">
        <div className="mx-auto max-w-4xl text-center">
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
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance text-foreground sm:mt-6 sm:text-6xl lg:text-7xl">
            <span className="block">{lead}</span>
            {rest ? <span className="sp-text-gradient block">{rest}</span> : null}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-pretty text-muted-foreground sm:mt-6 sm:text-xl">
            {siteConfig.description}
          </p>
          <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:mt-9 sm:flex-row sm:items-center">
            <Link
              href="/signup"
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-12 px-6 text-base shadow-lg shadow-primary/25 sm:h-11",
              )}
            >
              Get started free
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/health-check"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 bg-background/70 px-6 text-base backdrop-blur sm:h-11")}
            >
              <Stethoscope className="size-4" aria-hidden="true" />
              Check your sheet&apos;s health, free
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            No credit card needed. Your data stays private to your account, and you can export it whenever you like.
          </p>
          <ul className="mx-auto mt-6 flex max-w-2xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-foreground/80">
            {PROOF_POINTS.map((point) => (
              <li key={point} className="inline-flex items-center gap-1.5">
                <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative mt-12 sm:mt-16">
          <FloatingChip className="sp-float -top-5 left-32">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              <Calculator className="size-4" />
            </span>
            <span className="text-left">
              <span className="block text-sm font-semibold text-foreground tabular-nums">$4,453.25</span>
              <span className="block text-xs text-muted-foreground">Added up by code from 4 rows</span>
            </span>
          </FloatingChip>
          <FloatingChip className="sp-float sp-float-late -top-5 right-10">
            <span className="grid size-8 place-items-center rounded-lg bg-chart-3/20 text-foreground">
              <BarChart3 className="size-4" />
            </span>
            <span className="text-left">
              <span className="block text-sm font-semibold text-foreground">Chart pinned</span>
              <span className="block text-xs text-muted-foreground">Stays current as data changes</span>
            </span>
          </FloatingChip>
          <FloatingChip className="sp-float sp-float-late -bottom-7 right-16">
            <span className="grid size-8 place-items-center rounded-lg bg-muted text-foreground">
              <Undo2 className="size-4" />
            </span>
            <span className="text-left">
              <span className="block text-sm font-semibold text-foreground">3 rows restored</span>
              <span className="block text-xs text-muted-foreground">Undone in one click</span>
            </span>
          </FloatingChip>
          <div className="sp-glow-border mx-auto w-full max-w-5xl rounded-[1.0625rem] p-px shadow-2xl shadow-primary/20">
            <ProductPreview />
          </div>
        </div>
      </div>
    </section>
  );
}
