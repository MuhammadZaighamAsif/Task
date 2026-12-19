"use client";

import { useEffect, useRef } from "react";

/** Single-key shortcuts on a sheet page. They work whenever you are not typing in a box or a cell. */
export type SheetShortcut = "search" | "fullscreen" | "addRow" | "addColumn" | "askAi" | "cellLines" | "help";

export const SHORTCUT_KEYS: Record<SheetShortcut, string> = {
  search: "/",
  fullscreen: "F",
  addRow: "N",
  addColumn: "C",
  askAi: "A",
  cellLines: "G",
  help: "?",
};

export type ShortcutGroup = { title: string; items: { keys: string[]; label: string }[] };

/** What the "Keyboard shortcuts" dialog lists. */
export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: "Anywhere on the sheet",
    items: [
      { keys: [SHORTCUT_KEYS.search], label: "Search every column" },
      { keys: [SHORTCUT_KEYS.fullscreen], label: "Full screen on or off" },
      { keys: [SHORTCUT_KEYS.addRow], label: "Add a row" },
      { keys: [SHORTCUT_KEYS.addColumn], label: "Add a column" },
      { keys: [SHORTCUT_KEYS.askAi], label: "Ask the assistant" },
      { keys: [SHORTCUT_KEYS.cellLines], label: "Show or hide cell lines" },
      { keys: ["Ctrl", "K"], label: "Search the whole app" },
      { keys: ["Ctrl", "J"], label: "Open or close the assistant" },
      { keys: ["Ctrl", "S"], label: "Save your edits" },
      { keys: ["Ctrl", "Z"], label: "Undo the last edit or paste (or the last save)" },
      { keys: ["Ctrl", "Y"], label: "Redo what you undid (also Ctrl+Shift+Z)" },
      { keys: [SHORTCUT_KEYS.help], label: "Show this list" },
    ],
  },
  {
    title: "On a cell",
    items: [
      { keys: ["Click"], label: "Select a cell" },
      { keys: ["Double-click"], label: "Edit the cell" },
      { keys: ["↑", "↓", "←", "→"], label: "Move between cells" },
      { keys: ["Ctrl", "↑ ↓ ← →"], label: "Jump to the first or last row or column" },
      { keys: ["Shift", "↑ ↓ ← →"], label: "Select a block of cells (or drag, or Shift+click)" },
      { keys: ["Ctrl", "A"], label: "Select every cell" },
      { keys: ["Ctrl", "C"], label: "Copy the selected cells" },
      { keys: ["Ctrl", "X"], label: "Cut the selected cells" },
      { keys: ["Ctrl", "V"], label: "Paste, also from Google Sheets or Excel" },
      { keys: ["Ctrl", "D"], label: "Fill down: copy the top cell of the selection into the cells below it" },
      { keys: ["Right-click"], label: "Cut, copy, paste, fill down, clear, insert a column, delete the row" },
      { keys: ["Enter"], label: "Edit the cell, then finish and go down" },
      { keys: ["Tab"], label: "Finish the edit and go right" },
      { keys: ["Type"], label: "Replace what is in the cell" },
      { keys: ["Delete"], label: "Empty the selected cells" },
      { keys: ["Esc"], label: "Cancel an edit, shrink a block to one cell, or leave the cell so the keys above work" },
    ],
  },
  {
    title: "Column widths",
    items: [
      { keys: ["←", "→"], label: "Resize a column while its edge is selected" },
      { keys: ["Double-click"], label: "Back to the automatic width" },
    ],
  },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** A dialog, sheet or menu that is on screen (the assistant panel is always in the page, just hidden). */
export function overlayIsOpen(): boolean {
  return Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"]')).some((el) => el.getClientRects().length > 0);
}

/**
 * Listens for the sheet's single-key shortcuts. Keys typed into a box, a cell edit, or while a dialog or
 * menu is open are left alone, and so is anything with Ctrl, Cmd or Alt held.
 */
export function useSheetShortcuts(handlers: Partial<Record<SheetShortcut, () => void>>) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (isTypingTarget(event.target) || overlayIsOpen()) return;
      const key = event.key === "?" ? "?" : event.key.toLowerCase();
      const map: Record<string, SheetShortcut> = { "/": "search", f: "fullscreen", n: "addRow", c: "addColumn", a: "askAi", g: "cellLines", "?": "help" };
      const name = map[key];
      const run = name ? latest.current[name] : undefined;
      if (!run) return;
      event.preventDefault();
      run();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
