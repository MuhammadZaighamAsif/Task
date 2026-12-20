"use client";

import { useEffect, useLayoutEffect } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { applySidebarAttribute, isSidebarCollapsed, isSidebarShortcut, setSidebarCollapsed, useSidebarCollapsed } from "./sidebar-collapse";

/** Desktop-only icon button (in the top bar, where sidebar toggles live) that collapses the sidebar to icons and remembers the choice. */
export function SidebarCollapseToggle() {
  const collapsed = useSidebarCollapsed();
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

  // The layout's inline script covers full page loads; this covers arriving by client-side navigation.
  useLayoutEffect(() => {
    applySidebarAttribute();
  }, []);

  // Ctrl+B (⌘B on a Mac) folds the sidebar, as in most editors. Ignored while typing in a field.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const typing = Boolean(target?.closest("input, textarea, select, [contenteditable='true']"));
      if (!isSidebarShortcut(event, typing) || !window.matchMedia("(min-width: 1024px)").matches) return;
      event.preventDefault();
      setSidebarCollapsed(!isSidebarCollapsed());
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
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
            aria-keyshortcuts="Control+B Meta+B"
            className="hidden size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none lg:flex"
          />
        }
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        {label}
        <span aria-hidden="true" className="ml-2 inline-flex items-center gap-0.5">
          <Kbd>Ctrl</Kbd>
          <Kbd>B</Kbd>
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
