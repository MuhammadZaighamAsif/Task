import Link from "next/link";
import { HeaderShell } from "@/components/layout/header-shell";
import { Logo } from "@/components/layout/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NavLinks } from "@/components/layout/nav-links";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { getProfile, getViewer } from "@/lib/entitlements";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";

/** Text-link buttons in the header: 44px tall on touch, 36px with a mouse. */
const HEADER_BUTTON = "h-11 px-4 text-sm pointer-fine:h-9 pointer-fine:px-3";

type HeaderUser = { email: string; displayName: string | null; plan: Plan };

/** The signed-in (non-guest) user, or null. Never throws: any failure means "signed out". */
async function getHeaderUser(): Promise<HeaderUser | null> {
  try {
    const viewer = await getViewer();
    if (!viewer || viewer.isGuest) return null;
    const email = viewer.user.email ?? "";
    try {
      const profile = await getProfile(viewer);
      return { email, displayName: profile.displayName, plan: profile.plan };
    } catch {
      return { email, displayName: null, plan: viewer.plan };
    }
  } catch {
    return null;
  }
}

export async function SiteHeader() {
  const user = await getHeaderUser();

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2.5 focus:text-base focus:font-medium focus:text-foreground focus:shadow-lg focus:ring-2 focus:ring-ring focus:outline-none"
      >
        Skip to main content
      </a>
      <HeaderShell>
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4 sm:px-6 lg:gap-8">
          <Logo className="-ml-1 min-h-11 px-1" />
          <NavLinks items={siteConfig.nav} />
          {/* Header controls are 44px on touch screens and 36px with a mouse. */}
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
                <Link href="/login" className={cn(buttonVariants({ variant: "ghost" }), HEADER_BUTTON, "hidden sm:inline-flex")}>
                  Sign in
                </Link>
                <Link href="/signup" className={cn(buttonVariants(), HEADER_BUTTON, "hidden sm:inline-flex")}>
                  Get started
                </Link>
              </>
            )}
            <MobileNav signedIn={user !== null} />
          </div>
        </div>
      </HeaderShell>
    </>
  );
}
