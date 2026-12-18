"use client";

import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, FilePlus2, Link2, Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { DATA_HREF } from "./nav";
import { HIDE_WHEN_COLLAPSED } from "./sidebar-styles";

export type NewSpreadsheetKind = "upload" | "blank" | "link";

/** The My data page listens for this (detail: the kind) so the menu can act without a page change. */
export const NEW_SPREADSHEET_EVENT = "sheetpilot:new-spreadsheet";

const OPTIONS: { kind: NewSpreadsheetKind; label: string; hint: string; Icon: typeof Upload }[] = [
  { kind: "upload", label: "Upload a file", hint: "Excel or CSV", Icon: Upload },
  { kind: "blank", label: "Blank sheet", hint: "Choose your own columns", Icon: FilePlus2 },
  { kind: "link", label: "Google Sheets link", hint: "Import a shared sheet", Icon: Link2 },
];

/**
 * "New spreadsheet" with the three ways to start. On the My data page it acts
 * in place; anywhere else it goes there and opens the right dialog.
 */
export function NewSpreadsheetMenu({
  className,
  collapsible = false,
  compactLabel = false,
}: {
  className?: string;
  /** Inside the desktop sidebar: shrink to the plus icon when the sidebar is collapsed. */
  collapsible?: boolean;
  /** Show "New" instead of "New spreadsheet" on narrow screens. */
  compactLabel?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();

  function choose(kind: NewSpreadsheetKind) {
    if (pathname === DATA_HREF) {
      window.dispatchEvent(new CustomEvent<NewSpreadsheetKind>(NEW_SPREADSHEET_EVENT, { detail: kind }));
    } else {
      router.push(`${DATA_HREF}?new=${kind}`);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button className={cn("gap-1.5", className)} />}>
        <Plus aria-hidden="true" />
        <span className={cn(collapsible && HIDE_WHEN_COLLAPSED)}>
          {compactLabel ? (
            <>
              <span className="sm:hidden">New</span>
              <span className="hidden sm:inline">New spreadsheet</span>
            </>
          ) : (
            "New spreadsheet"
          )}
        </span>
        <ChevronDown aria-hidden="true" className={cn("size-3.5 opacity-70", collapsible && "lg:in-data-[sidebar=collapsed]:hidden")} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {OPTIONS.map(({ kind, label, hint, Icon }) => (
          <DropdownMenuItem key={kind} className="min-h-11 gap-3 lg:min-h-10" onClick={() => choose(kind)}>
            <Icon aria-hidden="true" className="text-primary" />
            <span className="flex flex-col">
              <span className="text-sm font-medium">{label}</span>
              <span className="text-xs text-muted-foreground">{hint}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
