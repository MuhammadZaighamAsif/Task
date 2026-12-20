"use client";

import Link from "next/link";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useAccount } from "@/components/layout/use-account";
import { UserMenu } from "@/components/layout/user-menu";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Text-link buttons in the header: 44px tall on touch, 36px with a mouse. */
const HEADER_BUTTON = "h-11 px-4 text-sm pointer-fine:h-9 pointer-fine:px-3";

/**
 * The right side of the public header. The page itself is the same for everyone (and cached), so
 * "Sign in / Get started" is what is sent, and it switches to "Dashboard + account menu" in the
 * browser when someone is signed in.
 */
export function HeaderActions() {
  const account = useAccount();
  const user = account.status === "user" ? account : null;
  // The page is cached and the same for everyone, so who is signed in is only known after it loads. Until then
  // the buttons keep their space but stay invisible, so a signed-in person never sees "Sign in" flash and swap.
  const settling = account.status === "loading";

  return (
    <div className="ml-auto flex items-center gap-1.5 [&_button]:size-11 pointer-fine:[&_button]:size-9">
      <ThemeToggle />
      {user ? (
        <>
          <Link href="/dashboard" className={cn(buttonVariants(), HEADER_BUTTON, "hidden sm:inline-flex")}>
            Dashboard
          </Link>
          <UserMenu email={user.email} displayName={user.displayName} plan={user.plan} />
        </>
      ) : (
        <>
          <Link
            href="/login"
            tabIndex={settling ? -1 : undefined}
            className={cn(buttonVariants({ variant: "ghost" }), HEADER_BUTTON, "hidden sm:inline-flex", settling && "invisible")}
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            tabIndex={settling ? -1 : undefined}
            className={cn(buttonVariants(), HEADER_BUTTON, "hidden sm:inline-flex", settling && "invisible")}
          >
            Get started
          </Link>
        </>
      )}
      <MobileNav signedIn={user !== null} />
    </div>
  );
}
