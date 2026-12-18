"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActiveHref } from "@/components/layout/nav-active";
import { cn } from "@/lib/utils";

/** Desktop navigation links. Client-side only to know which page is current. */
export function NavLinks({ items }: { items: readonly { label: string; href: string }[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="hidden items-center gap-0.5 lg:flex">
      {items.map((item) => {
        const active = isActiveHref(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-fine:min-h-9",
              active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
