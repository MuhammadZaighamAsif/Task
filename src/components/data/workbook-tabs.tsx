"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useUpgradePrompt } from "@/components/paywall/use-upgrade-prompt";
import { datasetPath } from "@/lib/data/slug";
import type { ColumnType, WorkbookTab } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { ApiError, addTab, errorMessage } from "./api";
import { BlankSheetDialog } from "./blank-sheet-dialog";
import { ADD_TAB_EVENT } from "./events";
import { carryFullscreen, inFullscreen } from "./fullscreen-carry";
import { DeleteTabDialog, RenameTabDialog, type TabTarget } from "./tab-dialogs";

type Current = { id: string; slug: string; name: string; rowCount: number };

const ADD_TAB_WORDS = {
  title: "Add a tab",
  description: "A tab is another sheet in the same workbook. Name it and choose its columns; you can rename the tab or change columns later.",
  nameLabel: "Tab name",
  namePlaceholder: "For example: Orders",
  nameError: "Give the tab a name.",
  submit: "Add tab",
  busy: "Adding…",
};

/**
 * The tabs of a workbook, like the tabs at the bottom of Google Sheets: one click moves to another sheet of the
 * same file. A spreadsheet on its own shows its name as the only tab, so a tab can be added to it; adding one
 * turns it into a workbook. The open tab has a menu to rename or delete it.
 */
export function WorkbookTabs({ tabs, current }: { tabs: readonly WorkbookTab[]; current: Current }) {
  const router = useRouter();
  const pathname = usePathname();
  const { openFor, element: upgradeElement } = useUpgradePrompt();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<TabTarget | null>(null);
  const [deleting, setDeleting] = useState<TabTarget | null>(null);

  // The Add menu above the table asks for this dialog too.
  useEffect(() => {
    const open = () => setAdding(true);
    window.addEventListener(ADD_TAB_EVENT, open);
    return () => window.removeEventListener(ADD_TAB_EVENT, open);
  }, []);

  const isWorkbook = tabs.length >= 2;
  const shown: readonly WorkbookTab[] = isWorkbook ? tabs : [{ id: current.id, slug: current.slug, label: current.name, rowCount: current.rowCount }];

  function go(slug: string) {
    // A move to another tab opens another sheet page; keep the reader in full screen if they were in it.
    if (inFullscreen()) carryFullscreen();
    router.push(datasetPath(slug));
  }

  async function create(input: { name: string; columns: { label: string; type: ColumnType }[] }): Promise<string | null> {
    try {
      const tab = await addTab(current.id, input);
      toast.success(`Added the tab "${tab.tabName}"`);
      go(tab.slug);
      return null;
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 402 && failure.limit) {
        openFor(failure.limit, pathname);
        return null;
      }
      return errorMessage(failure);
    }
  }

  function afterDelete(id: string) {
    const index = shown.findIndex((tab) => tab.id === id);
    const next = shown[index - 1] ?? shown[index + 1];
    if (next) go(next.slug);
    else router.refresh();
  }

  return (
    <nav aria-label="Sheets in this workbook" className="-mt-1 flex min-w-0 items-end gap-1 border-b border-border pb-px">
      <ul className="flex min-w-0 items-end gap-1 overflow-x-auto [scrollbar-width:thin]">
        {shown.map((tab) => {
          const isCurrent = tab.id === current.id;
          return (
            <li key={tab.id} className="shrink-0">
              <div
                className={cn(
                  "flex items-center rounded-t-lg border border-b-0",
                  isCurrent ? "border-border bg-card" : "border-transparent hover:bg-muted",
                )}
              >
                <Link
                  href={datasetPath(tab.slug)}
                  aria-current={isCurrent ? "page" : undefined}
                  title={`${tab.label} · ${tab.rowCount.toLocaleString("en-US")} ${tab.rowCount === 1 ? "row" : "rows"}`}
                  onClick={() => {
                    if (!isCurrent && inFullscreen()) carryFullscreen();
                  }}
                  className={cn(
                    "inline-flex min-h-11 max-w-56 items-center rounded-t-lg px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60 sm:min-h-9",
                    isCurrent ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                    isCurrent && isWorkbook && "pr-1",
                  )}
                >
                  <span className="truncate">{tab.label}</span>
                </Link>
                {isCurrent && isWorkbook ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={<Button variant="ghost" size="icon-sm" aria-label={`Options for the tab ${tab.label}`} className="mr-1 size-8 text-muted-foreground sm:size-7" />}
                    >
                      <ChevronDown aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-44">
                      <DropdownMenuItem className="min-h-9" onClick={() => setRenaming({ id: tab.id, label: tab.label, rowCount: tab.rowCount })}>
                        <Pencil aria-hidden="true" />
                        Rename tab
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" className="min-h-9" onClick={() => setDeleting({ id: tab.id, label: tab.label, rowCount: tab.rowCount })}>
                        <Trash2 aria-hidden="true" />
                        Delete tab
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setAdding(true)}
        title="Add a tab"
        className="mb-0.5 h-11 shrink-0 gap-1 px-2.5 text-muted-foreground sm:h-8"
      >
        <Plus aria-hidden="true" />
        <span className={cn(isWorkbook && "max-sm:sr-only")}>Add tab</span>
      </Button>

      <BlankSheetDialog open={adding} onOpenChange={setAdding} onCreate={create} words={ADD_TAB_WORDS} />
      <RenameTabDialog tab={renaming} onOpenChange={(open) => (open ? undefined : setRenaming(null))} onRenamed={() => router.refresh()} />
      <DeleteTabDialog tab={deleting} onOpenChange={(open) => (open ? undefined : setDeleting(null))} onDeleted={afterDelete} />
      {upgradeElement}
    </nav>
  );
}
