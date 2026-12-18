"use client";

import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

/**
 * Mobile navigation drawer. The sidebar contents are rendered on the server
 * and passed in as children; the drawer closes itself after a navigation.
 */
export function MobileNav({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // Remember which page the drawer was opened on: navigating elsewhere closes it.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;

  return (
    <Sheet open={open} onOpenChange={(next) => setOpenedOn(next ? pathname : null)}>
      <SheetTrigger
        render={<Button variant="ghost" size="icon" className="size-11 lg:hidden" aria-label="Open navigation menu" />}
      >
        <Menu aria-hidden="true" />
      </SheetTrigger>
      <SheetContent
        side="left"
        className="gap-0 bg-sidebar p-0 text-sidebar-foreground data-[side=left]:w-72 data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-72"
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SheetDescription className="sr-only">Move between dashboard sections.</SheetDescription>
        {/* Following a link to the page you are already on does not change the path, so close on any link click. */}
        <div
          className="min-h-0 flex-1"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest("a[href]")) setOpenedOn(null);
          }}
        >
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
