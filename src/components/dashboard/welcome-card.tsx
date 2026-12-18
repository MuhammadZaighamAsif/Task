"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "welcome-card-dismissed";
const CHANGE_EVENT = "welcome-card-change";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function isDismissed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function dismiss(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // Storage can be blocked (private mode); the card then simply stays until reload.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * First-run welcome with one clear next step. It is rendered on the server (so
 * first-time visitors see it immediately, with no layout shift) and hidden
 * after load only if this browser already dismissed it.
 */
export function WelcomeCard() {
  const dismissed = useSyncExternalStore(subscribe, isDismissed, () => false);
  if (dismissed) return null;

  const { primaryAction, name } = siteConfig;

  return (
    <section
      aria-labelledby="welcome-title"
      className="relative rounded-xl border border-primary/30 bg-primary/5 p-5 sm:p-6"
    >
      <Button
        variant="ghost"
        size="icon"
        onClick={dismiss}
        aria-label="Dismiss welcome message"
        className="absolute top-2 right-2 size-11 sm:size-8"
      >
        <X aria-hidden="true" />
      </Button>
      <div className="flex flex-col gap-4 pr-10 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="space-y-1">
          <h2 id="welcome-title" className="text-lg font-semibold tracking-tight text-foreground">
            Welcome to {name}!
          </h2>
          <p className="text-sm text-muted-foreground">
            Start with one step: <span className="font-medium text-foreground">{primaryAction.label}</span>.{" "}
            {primaryAction.description}
          </p>
        </div>
        <Link
          href={primaryAction.href}
          className={cn(buttonVariants({ size: "lg" }), "h-12 shrink-0 gap-2 px-5 text-base")}
        >
          {primaryAction.label}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </section>
  );
}
