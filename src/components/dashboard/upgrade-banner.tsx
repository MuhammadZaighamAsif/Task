import Link from "next/link";
import { Sparkles } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Subtle, non-dismissible upsell for Free users. */
export function UpgradeBanner() {
  return (
    <section
      aria-label="Upgrade"
      className="flex flex-col gap-4 rounded-xl border border-border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Sparkles aria-hidden="true" className="size-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-foreground">Get more done with Pro</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Raise your daily limits and unlock priority processing and advanced features.</p>
        </div>
      </div>
      <Link href="/pricing" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "shrink-0 self-start sm:self-auto")}>
        See plans
      </Link>
    </section>
  );
}
