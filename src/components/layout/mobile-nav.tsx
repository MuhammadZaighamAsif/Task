"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronRight, Menu, X } from "lucide-react";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { Logo } from "@/components/layout/logo";
import { isActiveHref } from "@/components/layout/nav-active";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/**
 * Menu shown below the `lg` breakpoint. A full-width sheet with large rows that
 * closes after any link is used. Focus is trapped and Esc closes it (Base UI dialog).
 */
export function MobileNav({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" />}>
        <Menu className="size-5" aria-hidden="true" />
      </SheetTrigger>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-none lg:hidden"
      >
        <SheetHeader className="h-14 flex-row items-center justify-between border-b px-4 py-0 sm:px-6">
          <SheetTitle className="sr-only">{siteConfig.name} menu</SheetTitle>
          <Logo className="-ml-1 min-h-11 px-1" />
          <SheetClose render={<Button variant="ghost" size="icon" className="size-11" aria-label="Close menu" />}>
            <X className="size-5" aria-hidden="true" />
          </SheetClose>
        </SheetHeader>
        <nav aria-label="Mobile" className="flex flex-1 flex-col overflow-y-auto px-2 py-3 sm:px-4">
          <ul className="divide-y divide-border">
            {siteConfig.nav.map((item) => {
              const active = isActiveHref(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={close}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-14 items-center justify-between gap-3 rounded-lg px-3 text-lg font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active ? "bg-muted text-foreground" : "text-foreground hover:bg-muted/60",
                    )}
                  >
                    {item.label}
                    <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex flex-col gap-3 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          {signedIn ? (
            <>
              <Link href="/dashboard" onClick={close} className={cn(buttonVariants({ size: "lg" }), "h-12 w-full text-base")}>
                Dashboard
              </Link>
              <SignOutForm>
                {(pending) => (
                  <Button type="submit" variant="outline" size="lg" disabled={pending} className="h-12 w-full text-base">
                    {pending ? "Signing out…" : "Sign out"}
                  </Button>
                )}
              </SignOutForm>
            </>
          ) : (
            <>
              <Link href="/signup" onClick={close} className={cn(buttonVariants({ size: "lg" }), "h-12 w-full text-base")}>
                Get started free
              </Link>
              <Link
                href="/login"
                onClick={close}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 w-full text-base")}
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
