"use client";

import Link from "next/link";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    // Surface to the browser console for debugging; the UI never shows the stack.
    console.error(error);
  }, [error]);

  return (
    <main id="main-content" className="flex min-h-screen flex-1 items-center justify-center px-4 py-24">
      <div role="alert" className="max-w-md text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full border border-border bg-muted text-destructive">
          <TriangleAlert className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Something went wrong</h1>
        <p className="mt-3 text-muted-foreground">
          An unexpected error occurred on our side. Please try again. If it keeps happening, contact{" "}
          <a
            href={`mailto:${siteConfig.supportEmail}`}
            className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {siteConfig.supportEmail}
          </a>{" "}
          and include the reference below, if one is shown.
        </p>
        {error.digest ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Reference: <code className="font-mono">{error.digest}</code>
          </p>
        ) : null}
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button size="lg" className="h-10 px-4 text-sm" onClick={() => retry()}>
            Try again
          </Button>
          <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 px-4 text-sm")}>
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
