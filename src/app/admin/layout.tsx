import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { Notice } from "@/components/admin/parts";
import { LogoMark } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { requireAdmin } from "@/lib/admin/auth";
import { getAdminSetup } from "@/lib/admin/data";
import { siteConfig } from "@/config/site";
import { NO_INDEX } from "@/lib/seo";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: NO_INDEX };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  const setup = getAdminSetup();

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <a
        href="#main-content"
        className="sr-only z-[60] rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur supports-backdrop-filter:bg-background/75">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link href="/admin" className="inline-flex items-center gap-2 rounded-md text-base font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <LogoMark className="size-7" />
            <span className="max-sm:sr-only">{siteConfig.name}</span>
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
            <ShieldCheck aria-hidden="true" className="size-3.5" />
            Admin
          </span>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden max-w-56 truncate text-xs text-muted-foreground md:inline">{admin.email}</span>
            <ThemeToggle />
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              <span className="max-sm:sr-only">Back to app</span>
            </Link>
          </div>
        </div>
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
          <AdminNav />
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 outline-none sm:px-6 sm:py-8">
        {setup.supabase ? (
          children
        ) : (
          <Notice tone="warn" title="The admin needs the Supabase service key">
            Set <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</code> on the server and redeploy. It is the only way to read every account; it is never sent to the browser.
          </Notice>
        )}
      </main>
    </div>
  );
}
