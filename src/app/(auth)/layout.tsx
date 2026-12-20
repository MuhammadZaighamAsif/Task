import type { Metadata } from "next";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { Logo } from "@/components/layout/logo";
import { siteConfig } from "@/config/site";
import { NO_INDEX } from "@/lib/seo";

// Sign-in and password screens are for people with an account, not for search results.
export const metadata: Metadata = { robots: NO_INDEX };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh flex-1 lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <header>
          <Logo />
        </header>
        <main id="main-content" className="flex flex-1 items-center justify-center py-12">{children}</main>
        <footer className="text-xs text-muted-foreground">
          &copy; {new Date().getFullYear()} {siteConfig.company}
        </footer>
      </div>

      <AuthShowcase />
    </div>
  );
}
