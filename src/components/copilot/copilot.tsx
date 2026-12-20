"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Sparkles, X } from "lucide-react";
import { USAGE_CHANGED_EVENT } from "@/components/dashboard/sidebar-plan";
import { useCurrentDatasetId } from "@/components/data/current-dataset";
import { useUpgradePrompt } from "@/components/paywall/use-upgrade-prompt";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { siteConfig } from "@/config/site";
import { COPILOT_OPEN_EVENT, TABLE_FILTER_EVENT, type CopilotOpenDetail } from "@/lib/data/types";
import type { Plan } from "@/lib/plans";
import { cn, noopSubscribe } from "@/lib/utils";
import type { Usage } from "./api";
import { CopilotPanel } from "./copilot-panel";

const detectApple = () => /Mac|iPhone|iPad|iPod/i.test(navigator.platform);

/**
 * The floating AI assistant. Mounted once in the dashboard layout.
 * On a dataset page it answers questions about that table and proposes
 * changes for confirmation; elsewhere it is a general helper.
 */
export function Copilot({ userId, plan, initialUsage }: { userId: string; plan: Plan; initialUsage: Usage }) {
  // The page that shows a table says which one is open; elsewhere the assistant is a general helper.
  const datasetId = useCurrentDatasetId();

  const [open, setOpen] = useState(false);
  // The panel is created on first open and then kept (hidden) so a running request survives closing it.
  const [mounted, setMounted] = useState(false);
  const [input, setInput] = useState("");
  const [usage, setUsage] = useState<Usage>(initialUsage);
  // Keep the sidebar's usage meter in step with the assistant without a page refresh.
  const reportUsage = useCallback((next: Usage) => {
    setUsage(next);
    window.dispatchEvent(new CustomEvent(USAGE_CHANGED_EVENT, { detail: next }));
  }, []);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();
  const { openFor, element: upgradeElement } = useUpgradePrompt();
  const isApple = useSyncExternalStore(noopSubscribe, detectApple, () => false);
  const shortcut = isApple ? "⌘ J" : "Ctrl J";

  const openPanel = useCallback((prompt?: string) => {
    setMounted(true);
    setOpen(true);
    if (prompt) setInput(prompt);
  }, []);

  const closePanel = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus());
  }, []);

  const toggle = useCallback(() => {
    if (open) closePanel();
    else openPanel();
  }, [open, closePanel, openPanel]);

  // Ctrl/⌘+J toggles the panel.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "j" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  // "Show these rows" filters the table behind us. On a phone the panel covers it, so step aside.
  useEffect(() => {
    const onShowRows = () => {
      if (window.matchMedia("(max-width: 1023px)").matches) setOpen(false);
    };
    window.addEventListener(TABLE_FILTER_EVENT, onShowRows);
    return () => window.removeEventListener(TABLE_FILTER_EVENT, onShowRows);
  }, []);

  // Other parts of the app ask us to open, optionally with a prefilled prompt.
  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<CopilotOpenDetail | undefined>).detail;
      openPanel(typeof detail?.prompt === "string" ? detail.prompt : undefined);
    };
    window.addEventListener(COPILOT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(COPILOT_OPEN_EVENT, onOpen);
  }, [openPanel]);

  // Move focus into the panel when it opens.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const target = inputRef.current ?? containerRef.current;
      target?.focus();
      if (target === inputRef.current && inputRef.current) {
        const end = inputRef.current.value.length;
        inputRef.current.setSelectionRange(end, end);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Esc closes, but only for keys pressed inside the panel (not in the upgrade dialog or elsewhere).
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (!containerRef.current?.contains(event.target as Node)) return;
    event.stopPropagation();
    closePanel();
  }

  // The assistant sits above a full-screen sheet (z-40) but below dialogs and menus (z-50).
  const label = `${siteConfig.name} AI assistant`;

  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-45 bg-foreground/30 lg:hidden print:hidden" aria-hidden onClick={closePanel} />
      ) : null}

      <div
        ref={containerRef}
        id={panelId}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        hidden={!open}
        onKeyDown={onKeyDown}
        className={cn(
          "fixed z-45 flex flex-col overflow-hidden border border-border bg-card text-card-foreground shadow-xl outline-none print:hidden",
          // Phones and tablets: a full-height bottom sheet over everything, including the tab bar.
          "inset-x-0 top-10 rounded-t-2xl border-b-0",
          // Desktop: a floating card above the button that leaves the table usable.
          "lg:inset-x-auto lg:top-auto lg:right-6 lg:bottom-24 lg:h-[600px] lg:max-h-[calc(100dvh-7rem)] lg:w-[400px] lg:rounded-2xl lg:border-b",
          "bottom-0 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-6 motion-safe:duration-200",
          !open && "hidden",
        )}
      >
        {mounted ? (
          <CopilotPanel
            key={datasetId ?? "general"}
            userId={userId}
            plan={plan}
            datasetId={datasetId}
            usage={usage}
            onUsage={reportUsage}
            input={input}
            onInput={setInput}
            inputRef={inputRef}
            onClose={closePanel}
            openUpgrade={openFor}
          />
        ) : null}
      </div>

      <TooltipProvider delay={300}>
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                ref={buttonRef}
                type="button"
                onClick={toggle}
                aria-label={open ? "Close AI assistant" : "Open AI assistant"}
                aria-expanded={open}
                aria-controls={panelId}
                aria-haspopup="dialog"
                aria-keyshortcuts="Control+J Meta+J"
                data-copilot-fab=""
                className={cn(
                  "fixed right-4 bottom-[calc(4rem+env(safe-area-inset-bottom)+1rem)] z-45 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-1 ring-foreground/10 transition-[transform,background-color,box-shadow] outline-none hover:bg-primary/90 hover:shadow-xl focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px motion-reduce:transition-none print:hidden",
                  "lg:right-6 lg:bottom-6",
                  // The sheet covers the button on small screens; its own Close button takes over.
                  open && "max-lg:hidden",
                )}
              />
            }
          >
            {open ? <X className="size-6" aria-hidden /> : <Sparkles className="size-6" aria-hidden />}
          </TooltipTrigger>
          <TooltipContent side="left" sideOffset={10}>
            <span>{open ? "Close assistant" : `Ask ${siteConfig.name} AI`}</span>
            <kbd className="rounded bg-background/15 px-1.5 py-0.5 font-sans text-[0.7rem] font-medium tabular-nums">
              {shortcut}
            </kbd>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {upgradeElement}
    </>
  );
}
