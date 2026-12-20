import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-24">
        <div className="max-w-md text-center">
          <p className="text-sm font-medium text-muted-foreground tabular-nums">404</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Page not found</h1>
          <p className="mt-3 text-muted-foreground">
            We couldn&apos;t find that page. It may have moved, or the address may be mistyped. You can go back to the
            home page or to your dashboard.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/" className={cn(buttonVariants({ size: "lg" }), "h-10 px-4 text-sm")}>
              Back to home
            </Link>
            <Link href="/dashboard" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 px-4 text-sm")}>
              Go to dashboard
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
