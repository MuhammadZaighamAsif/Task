"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Check, MessageSquarePlus, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { pluralize, relativeTime } from "@/components/data/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { CHAT_RETENTION } from "@/lib/chats/limits";
import { MAX_TITLE_LENGTH } from "@/lib/chats/title";
import type { ChatThreadSummary } from "@/lib/chats/types";
import { cn } from "@/lib/utils";
import type { HistoryStatus } from "./use-chat-threads";

const ICON_BUTTON = "size-11 text-muted-foreground lg:size-8";

type Props = {
  threads: ChatThreadSummary[];
  status: HistoryStatus;
  activeId: string | null;
  notice: string | null;
  /** "this spreadsheet" or "general chat": which conversations are listed. */
  contextLabel: string;
  retention: number;
  showProHint: boolean;
  onBack: () => void;
  onOpen: (id: string) => Promise<boolean>;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onRetry: () => void;
};

/** The list of saved conversations, shown in place of the chat inside the assistant panel. */
export function HistoryPanel({
  threads,
  status,
  activeId,
  notice,
  contextLabel,
  retention,
  showProHint,
  onBack,
  onOpen,
  onNew,
  onRename,
  onDelete,
  onRetry,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const backRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    backRef.current?.focus();
  }, []);

  // Esc leaves the history (not the whole assistant); rename and delete handle their own Esc first.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    onBack();
  }

  function focusRow(id: string) {
    requestAnimationFrame(() => document.getElementById(rowId(id))?.focus());
  }

  return (
    <div className="flex h-full min-h-0 flex-col" onKeyDown={onKeyDown}>
      <header className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2.5">
        <Button ref={backRef} type="button" variant="ghost" size="icon" className={ICON_BUTTON} onClick={onBack} aria-label="Back to chat" title="Back to chat">
          <ArrowLeft aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm leading-tight font-semibold text-foreground">Conversations</h2>
          <p className="truncate text-xs leading-tight text-muted-foreground">Saved for {contextLabel}</p>
        </div>
        <Button type="button" variant="outline" className="h-11 px-3 text-sm lg:h-8" onClick={onNew}>
          <MessageSquarePlus aria-hidden />
          New chat
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
        {notice ? (
          <p role="status" className="mb-3 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
            {notice}
          </p>
        ) : null}

        {status === "loading" ? (
          <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading conversations">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : status === "unavailable" ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-muted/40 p-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">History unavailable</p>
              <p className="text-sm text-muted-foreground">
                We can&apos;t reach your saved conversations right now. The assistant still works, and this chat stays in this tab.
              </p>
            </div>
            <Button type="button" variant="outline" className="h-11 px-3 text-sm lg:h-8" onClick={onRetry}>
              <RotateCcw aria-hidden />
              Try again
            </Button>
          </div>
        ) : threads.length === 0 ? (
          <p className="px-2 py-8 text-center text-sm text-muted-foreground">
            No saved conversations yet. Your chats are saved here after the assistant replies.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {threads.map((thread) => (
              <ThreadRow
                key={thread.id}
                thread={thread}
                active={thread.id === activeId}
                editing={editingId === thread.id}
                confirming={confirmingId === thread.id}
                onOpen={() => void onOpen(thread.id)}
                onStartEdit={() => {
                  setConfirmingId(null);
                  setEditingId(thread.id);
                }}
                onStopEdit={() => {
                  setEditingId(null);
                  focusRow(thread.id);
                }}
                onSave={(title) => {
                  setEditingId(null);
                  if (title !== thread.title) onRename(thread.id, title);
                  focusRow(thread.id);
                }}
                onAskDelete={() => {
                  setEditingId(null);
                  setConfirmingId(thread.id);
                }}
                onKeep={() => {
                  setConfirmingId(null);
                  focusRow(thread.id);
                }}
                onConfirmDelete={() => {
                  setConfirmingId(null);
                  onDelete(thread.id);
                }}
              />
            ))}
          </ul>
        )}
      </div>

      <footer className="shrink-0 space-y-1.5 border-t border-border bg-card px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {showProHint ? (
          <p className="text-xs text-muted-foreground">
            Free keeps your {retention} most recent conversations here; older ones are removed as you chat.{" "}
            <Link href="/pricing" className="font-medium text-foreground underline underline-offset-4">
              Pro keeps {CHAT_RETENTION.pro}
            </Link>
            .
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">Conversations are saved to your account and can be deleted here.</p>
      </footer>
    </div>
  );
}

function rowId(id: string): string {
  return `history-row-${id}`;
}

function ThreadRow({
  thread,
  active,
  editing,
  confirming,
  onOpen,
  onStartEdit,
  onStopEdit,
  onSave,
  onAskDelete,
  onKeep,
  onConfirmDelete,
}: {
  thread: ChatThreadSummary;
  active: boolean;
  editing: boolean;
  confirming: boolean;
  onOpen: () => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onSave: (title: string) => void;
  onAskDelete: () => void;
  onKeep: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <li className={cn("rounded-xl border border-border", active ? "bg-muted/70" : "bg-card")}>
      {editing ? (
        <RenameForm initial={thread.title} onSave={onSave} onCancel={onStopEdit} />
      ) : confirming ? (
        <div role="group" aria-label={`Delete ${thread.title}`} className="flex flex-col gap-2 p-3">
          <p className="text-sm text-foreground">
            Delete <span className="font-medium">{thread.title}</span>? This can&apos;t be undone.
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="destructive" className="h-11 flex-1 px-3 text-sm lg:h-8" onClick={onConfirmDelete}>
              Delete
            </Button>
            <Button type="button" variant="outline" className="h-11 flex-1 px-3 text-sm lg:h-8" onClick={onKeep} autoFocus>
              Keep
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1 pr-1">
          <button
            id={rowId(thread.id)}
            type="button"
            onClick={onOpen}
            aria-current={active ? "true" : undefined}
            className="min-h-11 min-w-0 flex-1 rounded-xl px-3 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="block truncate text-sm font-medium text-foreground">{thread.title}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {active ? "Open now · " : ""}
              {relativeTime(thread.updatedAt)} · {pluralize(thread.messageCount, "message")}
            </span>
          </button>
          <Button type="button" variant="ghost" size="icon" className={ICON_BUTTON} onClick={onStartEdit} aria-label={`Rename ${thread.title}`} title="Rename">
            <Pencil aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon" className={ICON_BUTTON} onClick={onAskDelete} aria-label={`Delete ${thread.title}`} title="Delete">
            <Trash2 aria-hidden />
          </Button>
        </div>
      )}
    </li>
  );
}

function RenameForm({ initial, onSave, onCancel }: { initial: string; onSave: (title: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const title = draft.replace(/\s+/g, " ").trim();
    if (title) onSave(title);
    else onCancel();
  }

  return (
    <form method="post" onSubmit={submit} className="flex items-center gap-1 p-2">
      <Input
        ref={inputRef}
        autoFocus
        value={draft}
        maxLength={MAX_TITLE_LENGTH}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          onCancel();
        }}
        aria-label="Conversation title"
        className="h-11 flex-1 lg:h-8"
      />
      <Button type="submit" variant="ghost" size="icon" className={ICON_BUTTON} aria-label="Save title" title="Save">
        <Check aria-hidden />
      </Button>
      <Button type="button" variant="ghost" size="icon" className={ICON_BUTTON} onClick={onCancel} aria-label="Cancel rename" title="Cancel">
        <X aria-hidden />
      </Button>
    </form>
  );
}
