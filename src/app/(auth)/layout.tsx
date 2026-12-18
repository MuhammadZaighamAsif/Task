import { Check } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { siteConfig } from "@/config/site";

const BENEFITS = [
  "Start free, no credit card required",
  "Your data is private and protected by row-level security",
  "Upgrade, downgrade or cancel any time from Billing",
] as const;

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

      <aside className="hidden border-l border-border bg-muted/40 lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
        <div className="max-w-md space-y-8">
          <p className="text-3xl font-semibold tracking-tight text-foreground text-balance">{siteConfig.tagline}</p>
          <ul className="space-y-3">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-start gap-3 text-sm text-muted-foreground">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                {benefit}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
