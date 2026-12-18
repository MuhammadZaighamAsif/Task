"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAccount } from "@/components/layout/use-account";
import { buttonVariants } from "@/components/ui/button";
import { nextVisibility, shouldShowStickyCta } from "@/components/marketing/sticky-cta-state";
import { cn } from "@/lib/utils";

const HERO_ID = "hero";
const END_IDS = ["final-cta", "site-footer"] as const;

/**
 * Phone-only call-to-action bar fixed to the bottom of the screen. It appears
 * after the hero scrolls out of view and hides near the closing call to action
 * and the footer. Hidden bars are `inert`, so they cannot be tabbed to.
 */
export function StickyCta({ href = "/signup", label = "Get started free" }: { href?: string; label?: string }) {
  const account = useAccount();
  const [visibility, setVisibility] = useState<Readonly<Record<string, boolean>>>({ [HERO_ID]: true });

  useEffect(() => {
    const ids = [HERO_ID, ...END_IDS];
    const observer = new IntersectionObserver((entries) => {
      setVisibility((current) => {
        let next = current;
        for (const entry of entries) {
          if (entry.target.id) next = nextVisibility(next, entry.target.id, entry.isIntersecting);
        }
        return next;
      });
    });
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  // The sign-up bar is only for visitors: signed-in people never see it.
  const show = account.status !== "user" && shouldShowStickyCta({
    heroVisible: visibility[HERO_ID] ?? true,
    endVisible: END_IDS.some((id) => visibility[id] === true),
  });

  return (
    <div
      inert={!show}
      aria-hidden={!show}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_-6px_rgb(0_0_0/0.15)] backdrop-blur transition-transform duration-200 motion-reduce:transition-none md:hidden",
        show ? "translate-y-0" : "translate-y-full",
      )}
    >
      <Link href={href} className={cn(buttonVariants({ size: "lg" }), "h-12 w-full text-base")}>
        {label}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
