"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const THRESHOLD = 8;

function subscribe(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

const isScrolled = () => window.scrollY > THRESHOLD;
// The server (and first paint) renders the flat, at-the-top look: no mismatch.
const isScrolledOnServer = () => false;

/**
 * The sticky header frame. It only owns the scroll-dependent look (a border and
 * soft shadow once the page moves); the content is rendered on the server.
 */
export function HeaderShell({ children }: { children: ReactNode }) {
  const scrolled = useSyncExternalStore(subscribe, isScrolled, isScrolledOnServer);

  return (
    <header
      data-scrolled={scrolled}
      className={cn(
        "sticky top-0 z-40 w-full border-b bg-background/75 backdrop-blur-md transition-[border-color,box-shadow,background-color] duration-200 supports-[backdrop-filter]:bg-background/60 motion-reduce:transition-none",
        scrolled ? "border-border bg-background/90 shadow-sm shadow-foreground/5 supports-[backdrop-filter]:bg-background/80" : "border-transparent",
      )}
    >
      {children}
    </header>
  );
}
