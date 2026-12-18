import Link from "next/link";
import { Sparkles } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Subtle, non-dismissible upsell for Free users. */
export function UpgradeBanner() {
  return (
    <section
      aria-label="Upgrade"
      className="flex flex-col gap-4 rounded-2xl bg-gradient-to-r from-primary/10 via-primary/5 to-card p-5 ring-1 ring-primary/20 sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
          <Sparkles aria-hidden="true" className="size-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-foreground">Get more done with Pro</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Raise your daily limits and unlock priority processing and advanced features.</p>
        </div>
      </div>
      <Link href="/pricing" className={cn(buttonVariants({ size: "lg" }), "shrink-0 self-start sm:self-auto")}>
        See Pro plans
      </Link>
    </section>
  );
}
