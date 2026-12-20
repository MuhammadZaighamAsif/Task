"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { History, MessageSquarePlus, RotateCcw, TriangleAlert, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { AssistantAvatar } from "@/components/assistant/message-item";
import { Composer } from "@/components/assistant/composer";
import { Button, buttonVariants } from "@/components/ui/button";
import { UsageNudge } from "@/components/paywall/usage-nudge";
import { Skeleton } from "@/components/ui/skeleton";
import { ASSISTANT_LIMITS } from "@/lib/ai/assistant";
import {
  DATASET_CHANGED_EVENT,
  type DatasetChangedDetail,
  type DatasetSummary,
} from "@/lib/data/types";
import { LIMIT_REACHED, type LimitReachedBody, type Plan } from "@/lib/plans";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { ApiError, addTab, deleteDataset, errorMessage, getDatasetSummary, updateDataset } from "@/components/data/api";
import { carryFullscreen, inFullscreen } from "@/components/data/fullscreen-carry";
import { datasetPath } from "@/lib/data/slug";
import { parseReply, type Usage } from "./api";
import { applyVerb } from "./diff";
import { EmptyState } from "./empty-state";
import { rowsLabel } from "./format";
import { CopilotMessageItem } from "./message-item";
import {
  MAX_STORED_MESSAGES,
  loadMessages,
  newId,
  saveMessages,
  type CopilotMessage,
} from "./storage";
import { HistoryPanel } from "./history-panel";
import { ThinkingIndicator } from "./thinking-indicator";
import { RecipesButton } from "./recipes-dialog";
import { SheetPicker, type SheetChoice } from "./sheet-picker";
import { GENERAL_SUGGESTIONS, buildSuggestions, type Suggestion } from "./suggestions";
import { useChatThreads } from "./use-chat-threads";

const NETWORK_ERROR = "We couldn't reach the server. Check your connection and try again.";
const GENERIC_ERROR = "Something went wrong. Please try again.";

type DatasetInfo =
  | { status: "none" }
  | { status: "loading" }
  | { status: "ready"; dataset: DatasetSummary }
  | { status: "error"; notFound: boolean };

const NO_SHEETS: SheetChoice[] = [];

type ApiBody = Record<string, unknown>;

async function readBody(res: Response): Promise<ApiBody> {
  try {
    const data: unknown = await res.json();
    return typeof data === "object" && data !== null && !Array.isArray(data) ? (data as ApiBody) : {};
  } catch {
    return {};
  }
}

function messageOf(body: ApiBody): string | null {
  return typeof body.message === "string" && body.message ? body.message : null;
}

function isDatasetSummary(value: unknown): value is DatasetSummary {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "string" && typeof v.name === "string" && Array.isArray(v.columns);
}

function limitReason(body: ApiBody): LimitReachedBody["limit"] {
  const limit = body.limit;
  return limit === "npc_message" || limit === "rows" || limit === "datasets" || limit === "pro_feature" || limit === "generation" || limit === "regeneration"
    ? limit
    : "rows";
}

export function CopilotPanel({
  userId,
  plan,
  datasetId,
  usage,
  onUsage,
  input,
  onInput,
  inputRef,
  onClose,
  openUpgrade,
}: {
  userId: string;
  plan: Plan;
  datasetId: string | null;
  usage: Usage;
  onUsage: (usage: Usage) => void;
  input: string;
  onInput: (value: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onClose: () => void;
  openUpgrade: (reason: LimitReachedBody["limit"], returnTo?: string) => void;
}) {
  const contextKey = datasetId ?? "general";
  const pathname = usePathname();
  const router = useRouter();

  // The panel only mounts in the browser (after the first open), so reading session storage here is safe.
  const [messages, setMessages] = useState<CopilotMessage[]>(() => loadMessages(userId, contextKey));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<{ id: string; text: string } | null>(null);
  const [info, setInfo] = useState<DatasetInfo>(datasetId ? { status: "loading" } : { status: "none" });
  // Other sheets picked for questions about this one; the choice belongs to the open sheet only.
  const [extraPick, setExtraPick] = useState<{ forId: string | null; sheets: SheetChoice[] }>({ forId: null, sheets: [] });
  const extraSheets = datasetId !== null && extraPick.forId === datasetId ? extraPick.sheets : NO_SHEETS;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const selfChangeRef = useRef(false);

  const limited = usage.used >= usage.max;

  // Saved conversations are optional: without them the chat runs on session storage alone.
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyButtonRef = useRef<HTMLButtonElement | null>(null);
  function replaceConversation(next: CopilotMessage[]) {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages(next);
    setError(null);
    setPreviewError(null);
    setSending(false);
    stickRef.current = true;
  }
  const history = useChatThreads({ userId, plan, datasetId, messages, sending, onReplace: replaceConversation });

  useEffect(() => {
    saveMessages(userId, contextKey, messages);
  }, [userId, contextKey, messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Keep the newest message in view, unless the reader scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, sending, error, limited, historyOpen]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  const focusInput = useCallback(
    (cursorToEnd = false) => {
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (!el) return;
        el.focus();
        if (cursorToEnd) el.setSelectionRange(el.value.length, el.value.length);
      });
    },
    [inputRef],
  );

  /* ---------------------------- dataset context ---------------------------- */

  const loadDataset = useCallback(
    async (signal?: AbortSignal) => {
      if (!datasetId) return;
      try {
        // Shares one request with the table when both refresh after the same change.
        const dataset = await getDatasetSummary(datasetId);
        if (signal?.aborted) return;
        if (isDatasetSummary(dataset)) setInfo({ status: "ready", dataset });
        else setInfo({ status: "error", notFound: false });
      } catch (failure) {
        if (signal?.aborted) return;
        setInfo({ status: "error", notFound: failure instanceof ApiError && failure.status === 404 });
      }
    },
    [datasetId],
  );

  useEffect(() => {
    if (!datasetId) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set only after the response arrives
    void loadDataset(controller.signal);
    return () => controller.abort();
  }, [datasetId, loadDataset]);

  // Another part of the app changed the table: refetch its columns and retire previews that may no longer be accurate.
  useEffect(() => {
    if (!datasetId) return;
    const onChanged = (event: Event) => {
      if (selfChangeRef.current) return;
      const detail = (event as CustomEvent<DatasetChangedDetail>).detail;
      if (detail?.datasetId !== datasetId) return;
      setMessages((current) =>
        current.some((m) => m.previewState === "pending")
          ? current.map((m) => (m.previewState === "pending" ? { ...m, previewState: "stale" as const } : m))
          : current,
      );
      // Editing a cell leaves the columns and row count as they were: no need to refetch them.
      if (detail.scope !== "cells") void loadDataset();
    };
    window.addEventListener(DATASET_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATASET_CHANGED_EVENT, onChanged);
  }, [datasetId, loadDataset]);

  const columns = info.status === "ready" ? info.dataset.columns : [];

  function announceChange() {
    if (!datasetId) return;
    selfChangeRef.current = true;
    try {
      window.dispatchEvent(new CustomEvent<DatasetChangedDetail>(DATASET_CHANGED_EVENT, { detail: { datasetId } }));
    } finally {
      selfChangeRef.current = false;
    }
  }

  /* -------------------------------- sending -------------------------------- */

  const submit = useCallback(
    async (history: CopilotMessage[]) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      stickRef.current = true;
      const startedAt = performance.now();
      setSending(true);
      setError(null);

      const endpoint = datasetId ? `/api/datasets/${datasetId}/assistant` : "/api/assistant";
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: history.slice(-ASSISTANT_LIMITS.maxMessages).map(({ role, content }) => ({ role, content })),
            ...(datasetId && extraSheets.length > 0 ? { extraDatasetIds: extraSheets.map((s) => s.id) } : {}),
          }),
          signal: controller.signal,
        });
        const body = await readBody(res);

        if (res.status === 401) {
          router.push(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        if (res.status === 402 && body.error === LIMIT_REACHED) {
          const used = typeof body.used === "number" ? body.used : usage.max;
          const max = typeof body.max === "number" ? body.max : usage.max;
          onUsage({ used: Math.max(used, max), max });
          return;
        }
        const reply = res.ok ? parseReply(body) : null;
        if (reply) {
          const message: CopilotMessage = {
            id: newId(),
            role: "assistant",
            content: reply.reply,
            ...(reply.result ? { result: reply.result } : {}),
            ...(reply.parts ? { parts: reply.parts } : {}),
            ...(reply.preview ? { preview: reply.preview, previewState: "pending" as const } : {}),
            ...(reply.tabChange ? { tabChange: reply.tabChange, previewState: "pending" as const } : {}),
            tookMs: Math.round(performance.now() - startedAt),
          };
          setMessages((current) => [...current, message].slice(-MAX_STORED_MESSAGES));
          if (reply.usage) onUsage(reply.usage);
          return;
        }
        setError(messageOf(body) ?? GENERIC_ERROR);
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(NETWORK_ERROR);
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setSending(false);
          if (document.activeElement === document.body || document.activeElement === null) focusInput();
        }
      }
    },
    [datasetId, extraSheets, focusInput, onUsage, pathname, router, usage.max],
  );

  function sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending || limited || trimmed.length > ASSISTANT_LIMITS.maxContentLength) return;
    const history = [...messages, { id: newId(), role: "user" as const, content: trimmed }].slice(-MAX_STORED_MESSAGES);
    setMessages(history);
    onInput("");
    focusInput();
    void submit(history);
  }

  function retry() {
    if (sending || limited || messages.length === 0) return;
    void submit(messages);
  }

  function pick(suggestion: Suggestion) {
    if (suggestion.send) {
      sendText(suggestion.text);
    } else {
      onInput(suggestion.text);
      focusInput(true);
    }
  }

  function newConversation() {
    history.startNew();
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    onInput("");
    setError(null);
    setPreviewError(null);
    setSending(false);
    stickRef.current = true;
    focusInput();
  }

  function openHistory() {
    void history.refresh();
    setHistoryOpen(true);
  }

  function closeHistory() {
    setHistoryOpen(false);
    requestAnimationFrame(() => historyButtonRef.current?.focus());
  }

  async function openSaved(id: string) {
    const opened = await history.open(id);
    if (opened) {
      setHistoryOpen(false);
      focusInput();
    }
    return opened;
  }

  /* ------------------------------- actions --------------------------------- */

  const patchMessage = useCallback((id: string, patch: (message: CopilotMessage) => CopilotMessage) => {
    setMessages((current) => current.map((m) => (m.id === id ? patch(m) : m)));
  }, []);

  /** Applies a tab change the assistant proposed, with the same calls the tab buttons make. */
  async function confirmTab(id: string, change: NonNullable<CopilotMessage["tabChange"]>) {
    if (!datasetId) return;
    setPreviewError(null);
    patchMessage(id, (m) => ({ ...m, previewState: "applying" }));
    const finish = (content: string) => {
      setMessages((current) =>
        [...current.map((m) => (m.id === id ? { ...m, previewState: "applied" as const } : m.previewState === "pending" ? { ...m, previewState: "stale" as const } : m)), { id: newId(), role: "assistant" as const, content }].slice(
          -MAX_STORED_MESSAGES,
        ),
      );
      stickRef.current = true;
    };
    try {
      if (change.op === "add") {
        const tab = await addTab(datasetId, { name: change.name, ...(change.columns ? { columns: change.columns } : {}) });
        finish(`Done: the tab "${tab.tabName}" was added.`);
        toast.success(`Added the tab "${tab.tabName}"`);
        if (inFullscreen()) carryFullscreen();
        router.push(datasetPath(tab.slug));
        return;
      }
      if (change.op === "rename") {
        await updateDataset(change.tabId, { tabName: change.name });
        finish(`Done: the tab is now called "${change.name}".`);
        if (change.tabId === datasetId) announceChange();
        router.refresh();
        return;
      }
      await deleteDataset(change.tabId);
      finish(`Done: the tab "${change.label}" was deleted.`);
      if (change.tabId === datasetId) {
        if (inFullscreen()) carryFullscreen();
        router.push(change.nextSlug ? datasetPath(change.nextSlug) : "/dashboard/data");
      } else {
        router.refresh();
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 402 && failure.limit) {
        patchMessage(id, (m) => ({ ...m, previewState: "pending" }));
        setPreviewError({ id, text: "This would go over your plan's spreadsheet limit. Nothing was changed." });
        openUpgrade(failure.limit, pathname);
        return;
      }
      // A tab that was already deleted or renamed elsewhere: the proposal no longer matches the workbook.
      const gone = failure instanceof ApiError && (failure.status === 404 || failure.status === 400);
      patchMessage(id, (m) => ({ ...m, previewState: gone ? "stale" : "pending" }));
      setPreviewError({ id, text: `${errorMessage(failure)} Nothing was changed.` });
    }
  }

  async function confirm(id: string) {
    const target = messages.find((m) => m.id === id);
    if (target?.tabChange && target.previewState === "pending") {
      await confirmTab(id, target.tabChange);
      return;
    }
    if (!datasetId || !target?.preview || target.previewState !== "pending") return;
    const preview = target.preview;
    setPreviewError(null);
    patchMessage(id, (m) => ({ ...m, previewState: "applying" }));

    try {
      const res = await fetch(`/api/datasets/${datasetId}/actions/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: preview.plan, actor: "assistant", ...(preview.fingerprint ? { expect: preview.fingerprint } : {}) }),
      });
      const body = await readBody(res);

      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(pathname)}`);
        patchMessage(id, (m) => ({ ...m, previewState: "pending" }));
        return;
      }
      if (res.status === 402 && body.error === LIMIT_REACHED) {
        patchMessage(id, (m) => ({ ...m, previewState: "pending" }));
        setPreviewError({ id, text: "This would go over your plan's row limit. Nothing was changed." });
        openUpgrade(limitReason(body), pathname);
        return;
      }
      if (res.ok && typeof body.changeId === "string") {
        const affected = typeof body.affected === "number" ? body.affected : preview.affected;
        const done: CopilotMessage = {
          id: newId(),
          role: "assistant",
          content:
            preview.plan.kind === "add_column"
              ? "Done: the column was added."
              : preview.plan.kind === "delete_column"
                ? "Done: the column was deleted."
                : preview.plan.kind === "rename_column"
                  ? `Done: the column is now called "${preview.plan.label}".`
                  : `Done: ${rowsLabel(affected)} ${applyVerb(preview.plan.kind)}.`,
          undo: { changeId: body.changeId, state: "available" },
        };
        setMessages((current) =>
          [
            ...current.map((m) =>
              m.id === id
                ? { ...m, previewState: "applied" as const }
                : m.previewState === "pending"
                  ? { ...m, previewState: "stale" as const }
                  : m,
            ),
            done,
          ].slice(-MAX_STORED_MESSAGES),
        );
        stickRef.current = true;
        announceChange();
        return;
      }
      // The data moved on since this preview: it can't be confirmed any more, only asked for again.
      const stale = res.status === 409 && body.error === "stale_preview";
      patchMessage(id, (m) => ({ ...m, previewState: stale ? "stale" : "pending" }));
      setPreviewError({ id, text: messageOf(body) ?? "We couldn't apply that change. Nothing was changed. Please try again." });
    } catch {
      patchMessage(id, (m) => ({ ...m, previewState: "pending" }));
      setPreviewError({ id, text: `${NETWORK_ERROR} Nothing was changed.` });
    }
  }

  function cancel(id: string) {
    setPreviewError(null);
    patchMessage(id, (m) => (m.previewState === "pending" ? { ...m, previewState: "cancelled" } : m));
  }

  async function undo(id: string) {
    const target = messages.find((m) => m.id === id);
    if (!datasetId || !target?.undo || target.undo.state !== "available") return;
    const { changeId } = target.undo;
    patchMessage(id, (m) => (m.undo ? { ...m, undo: { ...m.undo, state: "undoing" } } : m));

    try {
      const res = await fetch(`/api/datasets/${datasetId}/changes/${encodeURIComponent(changeId)}/undo`, { method: "POST" });
      const body = await readBody(res);
      if (res.ok) {
        patchMessage(id, (m) => (m.undo ? { ...m, undo: { ...m.undo, state: "undone" } } : m));
        // Other open previews were computed before this undo.
        setMessages((current) =>
          current.map((m) => (m.previewState === "pending" ? { ...m, previewState: "stale" as const } : m)),
        );
        announceChange();
        toast.success("Change undone");
        return;
      }
      patchMessage(id, (m) => (m.undo ? { ...m, undo: { ...m.undo, state: "available" } } : m));
      toast.error(messageOf(body) ?? "We couldn't undo that change. Please try again.");
    } catch {
      patchMessage(id, (m) => (m.undo ? { ...m, undo: { ...m.undo, state: "available" } } : m));
      toast.error(NETWORK_ERROR);
    }
  }

  /* -------------------------------- render --------------------------------- */

  const last = messages[messages.length - 1];
  const showRetry = !sending && !limited && last?.role === "user";
  const hasMessages = messages.length > 0;
  const isPro = plan === "pro";

  const suggestions =
    datasetId === null
      ? GENERAL_SUGGESTIONS
      : info.status === "ready"
        ? buildSuggestions(info.dataset.columns, extraSheets)
        : info.status === "error"
          ? buildSuggestions([])
          : [];

  if (historyOpen) {
    return (
      <HistoryPanel
        threads={history.threads}
        status={history.status}
        activeId={history.activeId}
        notice={history.notice}
        contextLabel={datasetId === null ? "general chat" : "this spreadsheet"}
        retention={history.retention}
        showProHint={history.showProHint}
        onBack={closeHistory}
        onOpen={openSaved}
        onNew={() => {
          newConversation();
          setHistoryOpen(false);
        }}
        onRename={(id, title) => void history.rename(id, title)}
        onDelete={(id) => void history.remove(id)}
        onRetry={() => void history.refresh()}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2.5">
        <AssistantAvatar />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm leading-tight font-semibold text-foreground">{siteConfig.name} AI</h2>
          <p className="truncate text-xs leading-tight text-muted-foreground">
            {datasetId === null ? (
              "General help"
            ) : info.status === "ready" ? (
              <>Asking about: <span className="font-medium text-foreground">{info.dataset.name}</span></>
            ) : info.status === "loading" ? (
              <span className="inline-block h-3 w-32 rounded bg-muted align-middle motion-safe:animate-pulse" />
            ) : info.status === "error" && info.notFound ? (
              "This table wasn't found"
            ) : (
              "Asking about: this table"
            )}
          </p>
        </div>
        <Button
          ref={historyButtonRef}
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-muted-foreground lg:size-8"
          onClick={openHistory}
          aria-label="Conversation history"
          title="Conversation history"
        >
          <History aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-muted-foreground lg:size-8"
          onClick={newConversation}
          disabled={!hasMessages && !sending && input === ""}
          aria-label="New conversation"
          title="New conversation"
        >
          <MessageSquarePlus aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 text-muted-foreground lg:size-8"
          onClick={onClose}
          aria-label="Close assistant"
          title="Close (Esc)"
        >
          <X aria-hidden />
        </Button>
      </header>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        tabIndex={0}
        aria-label="Conversation"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50"
      >
        {!hasMessages ? (
          datasetId !== null && info.status === "loading" ? (
            <div className="flex flex-col gap-2 py-6" aria-busy="true">
              <Skeleton className="mx-auto h-5 w-40" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : datasetId !== null && info.status === "error" && info.notFound ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              We couldn&apos;t find this table. It may have been deleted.{" "}
              <Link href="/dashboard/data" className="font-medium text-foreground underline underline-offset-4">
                Back to your tables
              </Link>
            </p>
          ) : (
            <EmptyState
              title={datasetId ? "Ask about your data" : "How can I help?"}
              description={
                datasetId
                  ? "I work out the numbers from your table, and I always show you a change before making it."
                  : "Ask me anything, or tap an idea to start. You can edit it before sending."
              }
              suggestions={suggestions}
              onPick={pick}
              footer={datasetId ? undefined : "open-tables"}
            />
          )
        ) : null}

        <div className="flex flex-col gap-4">
          <div role="log" aria-live="polite" aria-relevant="additions" aria-label="Messages">
            <ul className="flex flex-col gap-4">
              {messages.map((message, index) => (
                <CopilotMessageItem
                  key={message.id}
                  message={message}
                  columns={columns}
                  isLatest={index === messages.length - 1}
                  canAsk={!sending && !limited && datasetId !== null}
                  onAsk={pick}
                  previewError={previewError?.id === message.id ? previewError.text : null}
                  onConfirm={(id) => void confirm(id)}
                  onCancel={cancel}
                  onUndo={(id) => void undo(id)}
                />
              ))}
            </ul>
          </div>

          <div role="status" aria-live="polite" className={cn(!sending && "sr-only")}>
            {sending ? <ThinkingIndicator about={datasetId ? "data" : "general"} /> : null}
          </div>

          {showRetry ? (
            <div
              role={error ? "alert" : undefined}
              className="flex flex-col gap-2 rounded-xl border border-border bg-muted/50 p-3"
            >
              <p className="flex items-start gap-2 text-sm text-foreground">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <span>{error ?? "This message hasn't been answered yet."}</span>
              </p>
              <Button type="button" variant="outline" className="h-11 self-start px-3 text-sm lg:h-9" onClick={retry}>
                <RotateCcw aria-hidden />
                Try again
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {limited ? null : <UsageNudge plan={plan} used={usage.used} max={usage.max} className="mb-2" />}
        {limited ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
                <Zap className="size-4" aria-hidden />
              </span>
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  {isPro ? "You've reached today's fair-use limit." : "You've used today's free AI messages."}
                </p>
                <p className="text-sm text-muted-foreground">
                  They reset at midnight UTC.{isPro ? "" : " Upgrade to Pro to keep going now."}
                </p>
              </div>
            </div>
            {isPro ? null : (
              <div className="flex gap-2">
                <Button type="button" className="h-11 flex-1 px-3 text-sm" onClick={() => openUpgrade("npc_message", pathname)}>
                  Upgrade to Pro
                </Button>
                <Link href="/pricing" className={cn(buttonVariants({ variant: "outline" }), "h-11 flex-1 px-3 text-sm")}>
                  See plans
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {datasetId ? (
              <div className="flex flex-wrap items-center gap-2">
                <SheetPicker
                  currentId={datasetId}
                  selected={extraSheets}
                  onChange={(sheets) => setExtraPick({ forId: datasetId, sheets })}
                  disabled={sending}
                />
                <RecipesButton
                  draft={input}
                  disabled={sending}
                  onUse={(prompt) => {
                    onInput(prompt);
                    focusInput(true);
                  }}
                />
              </div>
            ) : null}
            <Composer
              value={input}
              onChange={onInput}
              onSend={() => sendText(input)}
              sending={sending}
              inputRef={inputRef}
              plan={plan}
              used={usage.used}
              max={usage.max}
              placeholder={
                datasetId
                  ? extraSheets.length > 0
                    ? "Ask about these sheets…"
                    : "Ask about your data…"
                  : "Ask anything…"
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
