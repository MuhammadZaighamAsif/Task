"use client";

import { useLayoutEffect } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { applySidebarAttribute, setSidebarCollapsed, useSidebarCollapsed } from "./sidebar-collapse";

/** Desktop-only icon button (in the top bar, where sidebar toggles live) that collapses the sidebar to icons and remembers the choice. */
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
            aria-pressed={collapsed}
            className="hidden size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none lg:flex"
          />
        }
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
