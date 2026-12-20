import Link from "next/link";
import { ArrowRight, Stethoscope } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** `id="final-cta"` is observed by the mobile sticky call-to-action bar. */
export function CtaBand() {
  return (
    <section id="final-cta" aria-labelledby="cta-heading">
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="sp-glow-border rounded-[1.6rem] p-px">
        <div className="relative isolate overflow-hidden rounded-3xl bg-foreground px-5 py-14 text-center text-background sm:px-12 sm:py-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(40rem_18rem_at_50%_0%,color-mix(in_oklch,var(--primary)_55%,transparent),transparent)] opacity-60"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -bottom-24 -z-10 size-72 rounded-full bg-chart-3/30 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 opacity-20 [background-image:linear-gradient(to_right,var(--background)_1px,transparent_1px),linear-gradient(to_bottom,var(--background)_1px,transparent_1px)] [background-size:3rem_3rem] [mask-image:radial-gradient(ellipse_80%_70%_at_50%_0%,black,transparent)]"
          />
          <h2
            id="cta-heading"
            className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
          >
            Find out what your spreadsheet can tell you
          </h2>
          <p className="mx-auto mt-4 max-w-prose text-base text-pretty text-background/80 sm:text-lg">
            Create a free account, upload a sheet or try a sample, and ask your first question. It takes about a minute.
          </p>
          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link
              href="/signup"
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-12 bg-background px-6 text-base text-foreground hover:bg-background/90 sm:h-11",
              )}
            >
              Get started free
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/health-check"
              className={cn(
                buttonVariants({ variant: "ghost", size: "lg" }),
                "h-12 px-6 text-base text-background hover:bg-background/10 hover:text-background sm:h-11 dark:hover:bg-background/10",
              )}
            >
              <Stethoscope className="size-4" aria-hidden="true" />
              Try the free health check
            </Link>
          </div>
          <p className="mt-4 text-sm text-background/70">No credit card needed.</p>
        </div>
        </div>
      </div>
    </section>
  );
}
