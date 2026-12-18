"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { siteConfig } from "@/config/site";
import { COPILOT_OPEN_EVENT } from "@/lib/data/types";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";
import {
  buildPaletteItems,
  flattenSections,
  moveIndex,
  paletteShortcut,
  parseRecent,
  pushRecent,
  recentIdOf,
  searchPalette,
  type PaletteDataset,
  type PaletteItem,
} from "./palette-items";
import { getNavIcon } from "./nav-icons";

const noopSubscribe = () => () => {};
const isApplePlatform = () => /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

/** True on Apple devices (shows ⌘ instead of Ctrl). False on the server, so markup matches. */
function useIsApple(): boolean {
  return useSyncExternalStore(noopSubscribe, isApplePlatform, () => false);
}

const NO_DATASETS: readonly PaletteDataset[] = [];
const RECENT_KEY = "sheetpilot:palette-recent";
const recentListeners = new Set<() => void>();

function subscribeRecent(listener: () => void): () => void {
  recentListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    recentListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readRecentRaw(): string | null {
  try {
    return localStorage.getItem(RECENT_KEY);
  } catch {
    return null;
  }
}

/** Ids of the commands used most recently, newest first. Empty on the server and for new users. */
function useRecentIds(): string[] {
  // The raw string is the snapshot (a stable primitive); it is parsed only when it changes.
  const raw = useSyncExternalStore(subscribeRecent, readRecentRaw, () => null);
  return useMemo(() => parseRecent(raw), [raw]);
}

function rememberCommand(id: string): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(pushRecent(parseRecent(readRecentRaw()), id)));
  } catch {
    return; // Storage blocked: recents simply are not kept.
  }
  recentListeners.forEach((listener) => listener());
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-muted px-1.5 font-sans text-[0.7rem] font-medium text-muted-foreground">
      {children}
    </kbd>
  );
}

/**
 * Top-bar search button plus the command palette it opens (Ctrl/⌘ K, or "/"
 * when not typing in a field). One place to find any page, action or help answer.
 */
export function CommandPalette({ plan, datasets = NO_DATASETS }: { plan: Plan; datasets?: readonly PaletteDataset[] }) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const { setTheme } = useTheme();
  const isApple = useIsApple();
  const items = useMemo(() => buildPaletteItems(plan, undefined, datasets), [plan, datasets]);
  const recentIds = useRecentIds();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const result = paletteShortcut({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        inEditableField: isEditableTarget(event.target),
      });
      if (!result || event.isComposing) return;
      // Do not stack the palette on top of another open dialog when "/" is pressed.
      if (result === "open" && document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      setOpen((current) => (result === "toggle" ? !current : true));
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const run = useCallback(
    (item: PaletteItem) => {
      setOpen(false);
      const recentId = recentIdOf(item);
      if (recentId) rememberCommand(recentId);
      const { action } = item;
      if (action.type === "navigate") router.push(action.href);
      else if (action.type === "theme") setTheme(action.theme);
      else if (action.type === "copilot") window.dispatchEvent(new CustomEvent(COPILOT_OPEN_EVENT, { detail: {} }));
      else formRef.current?.requestSubmit();
    },
    [router, setTheme],
  );

  return (
    <>
      <Button
        variant="outline"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={() => setOpen(true)}
        className="max-lg:size-11 lg:w-60 lg:justify-start lg:font-normal lg:text-muted-foreground"
      >
        <Search aria-hidden="true" />
        <span className="sr-only lg:not-sr-only">Search…</span>
        <span aria-hidden="true" className="ml-auto hidden items-center gap-0.5 lg:inline-flex">
          <Kbd>{isApple ? "⌘" : "Ctrl"}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </Button>

      {/* Sign out is a plain POST form, submitted from the palette. */}
      <form ref={formRef} action="/auth/signout" method="post" hidden />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-[8vh] translate-y-0 gap-0 overflow-hidden p-0 sm:top-[12vh] sm:max-w-xl"
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">
            Find a page, run an action or read a help answer. Use the arrow keys to move, Enter to choose and Escape to close.
          </DialogDescription>
          <PaletteBody items={items} recentIds={recentIds} isApple={isApple} onRun={run} onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function PaletteBody({
  items,
  recentIds,
  isApple,
  onRun,
  onClose,
}: {
  items: readonly PaletteItem[];
  recentIds: readonly string[];
  isApple: boolean;
  onRun: (item: PaletteItem) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const baseId = useId();
  const listId = `${baseId}-list`;

  const sections = useMemo(() => searchPalette(items, query, recentIds), [items, query, recentIds]);
  const flat = useMemo(() => flattenSections(sections), [sections]);
  const indexById = useMemo(() => new Map(flat.map((item, index) => [item.id, index])), [flat]);
  const activeIndex = flat.length === 0 ? -1 : Math.min(active, flat.length - 1);
  const optionId = (item: PaletteItem) => `${baseId}-opt-${item.id}`;
  const activeId = activeIndex >= 0 ? optionId(flat[activeIndex]) : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive(moveIndex(activeIndex, 1, flat.length));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive(moveIndex(activeIndex, -1, flat.length));
        break;
      case "Home":
        if (flat.length > 0) {
          event.preventDefault();
          setActive(0);
        }
        break;
      case "End":
        if (flat.length > 0) {
          event.preventDefault();
          setActive(flat.length - 1);
        }
        break;
      case "Enter":
        if (activeIndex >= 0) {
          event.preventDefault();
          onRun(flat[activeIndex]);
        }
        break;
    }
  }

  return (
    <div className="flex flex-col">
      <div className="relative border-b border-border">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          aria-label="Search pages, spreadsheets, actions and help"
          placeholder="Search pages, spreadsheets, actions…"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-14 w-full bg-transparent pr-4 pl-11 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60 sm:text-sm"
        />
      </div>

      <p role="status" className="sr-only">
        {flat.length === 0 ? "No results" : `${flat.length} ${flat.length === 1 ? "result" : "results"} available`}
      </p>

      {/* Fixed height, so the dialog does not grow and shrink as you type. */}
      <div className="h-[min(22rem,52dvh)] overflow-y-auto overscroll-contain p-2">
        <div id={listId} role="listbox" aria-label="Results" className={cn(flat.length === 0 && "hidden")}>
          {sections.map((section) => {
            const headingId = `${baseId}-group-${section.group}`;
            return (
              <div key={section.group} role="group" aria-labelledby={headingId} className="mb-1 last:mb-0">
                <div id={headingId} className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                  {section.group}
                </div>
                {section.items.map((item) => {
                  const index = indexById.get(item.id) ?? -1;
                  const isActive = index === activeIndex;
                  const Icon = getNavIcon(item.icon);
                  return (
                    <div
                      key={item.id}
                      id={optionId(item)}
                      role="option"
                      aria-selected={isActive}
                      onClick={() => onRun(item)}
                      onMouseMove={() => {
                        if (!isActive) setActive(index);
                      }}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-foreground",
                        isActive && "bg-accent text-accent-foreground",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.shortcut ? (
                        <span aria-hidden="true" className="hidden items-center gap-0.5 sm:inline-flex">
                          {item.shortcut.map((key) => (
                            <Kbd key={key}>{key === "mod" ? (isApple ? "⌘" : "Ctrl") : key}</Kbd>
                          ))}
                        </span>
                      ) : isActive ? (
                        <CornerDownLeft aria-hidden="true" className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {flat.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <p className="text-sm font-medium text-foreground">Nothing found for “{query.trim()}”</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              Try a shorter or different word, or browse the help center.
            </p>
            <Link
              href={siteConfig.help.href}
              onClick={onClose}
              className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              Open the help center
            </Link>
          </div>
        ) : null}
      </div>

      <div
        aria-hidden="true"
        className="hidden items-center gap-4 border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground sm:flex"
      >
        <span className="inline-flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> to move
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>Enter</Kbd> to choose
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5">
          <Kbd>Esc</Kbd> to close
        </span>
      </div>
    </div>
  );
}
