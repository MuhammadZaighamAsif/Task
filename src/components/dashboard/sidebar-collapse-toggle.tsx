"use client";

import { useLayoutEffect } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { applySidebarAttribute, setSidebarCollapsed, useSidebarCollapsed } from "./sidebar-collapse";

/** Desktop-only button that collapses the sidebar to icons and remembers the choice. */
export function SidebarCollapseToggle() {
  const collapsed = useSidebarCollapsed();
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

  // The layout's inline script covers full page loads; this covers arriving by client-side navigation.
  useLayoutEffect(() => {
    applySidebarAttribute();
  }, []);

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!collapsed)}
            aria-label={label}
            className="hidden h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none lg:flex lg:in-data-[sidebar=collapsed]:justify-center lg:in-data-[sidebar=collapsed]:px-0"
          />
        }
      >
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span className="lg:in-data-[sidebar=collapsed]:sr-only">Collapse</span>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
