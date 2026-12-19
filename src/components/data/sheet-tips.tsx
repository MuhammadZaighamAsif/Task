"use client";

import { useSyncExternalStore } from "react";
import { Keyboard, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const KEY = "sheetpilot:sheet-tips";
const EVENT = "sheetpilot:sheet-tips-changed";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function isDismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "hidden";
  } catch {
    return false;
  }
}

/**
 * A one-line "how to use this sheet" strip above the table. Shown until the
 * reader closes it; the choice is remembered on this device.
 */
export function SheetTips() {
  // Server and first client render both say "dismissed", so nothing flashes in before the real value is read.
  const dismissed = useSyncExternalStore(subscribe, isDismissed, () => true);
  if (dismissed) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(KEY, "hidden");
    } catch {
      // Private mode: it simply comes back next visit.
    }
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <div className="hidden items-start gap-2 rounded-lg bg-primary/5 sm:flex px-3 py-2 text-sm text-foreground ring-1 ring-primary/10">
      <Keyboard aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-muted-foreground">
        <span className="font-medium text-foreground">Click a cell to select it, double-click to edit.</span> Copy and paste work like Google Sheets, including blocks of cells (Ctrl+C, Ctrl+V), Ctrl+D fills down, and a right-click opens more actions. Your edits wait until you save them (Ctrl+S) and Ctrl+Z undoes them. Click a
        column name to sort. Use <Sparkles aria-hidden="true" className="inline size-3.5 -translate-y-px text-primary" />
        <span className="sr-only">the sparkle button</span> to ask the assistant about a column or row. Press <kbd className="rounded border border-border bg-background px-1 font-sans text-[0.7rem]">?</kbd> to see all the keyboard shortcuts.
      </p>
      <Button variant="ghost" size="icon-sm" onClick={dismiss} aria-label="Hide tips" className="-my-1 size-8 shrink-0 text-muted-foreground">
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
