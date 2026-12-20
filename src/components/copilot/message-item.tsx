"use client";

import { Check, Hourglass, Loader2, Undo2 } from "lucide-react";
import { AssistantAvatar, CopyButton } from "@/components/assistant/message-item";
import { MessageText } from "@/components/assistant/message-text";
import { Button } from "@/components/ui/button";
import type { Column } from "@/lib/data/types";
import { PreviewCard } from "./preview-card";
import { TabChangeCard } from "./tab-change-card";
import { ResultView } from "./result-view";
import type { CopilotMessage } from "./storage";

function takenLabel(ms: number | undefined): string | null {
  if (ms === undefined) return null;
  return ms < 950 ? "under a second" : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)}s`;
}

function plainText(message: CopilotMessage): string {
  return [message.content, ...(message.parts ?? []).map((part) => part.text)].filter(Boolean).join("\n\n");
}

/** The end of an answer: it is finished, how long it took, or that it is waiting for you. */
function AnswerFooter({ message }: { message: CopilotMessage }) {
  const waiting = message.previewState === "pending" || message.previewState === "applying";
  const took = takenLabel(message.tookMs);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-1.5 text-xs text-muted-foreground">
      {waiting ? (
        <p role="status" className="flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
          <Hourglass aria-hidden="true" className="size-3.5" />
          Waiting for you to confirm or cancel
        </p>
      ) : (
        <p className="flex items-center gap-1.5">
          <Check aria-hidden="true" className="size-3.5 text-primary" />
          <span>Answer complete{took ? ` · ${took}` : ""}</span>
        </p>
      )}
      <CopyButton text={plainText(message)} />
    </div>
  );
}

export function CopilotMessageItem({
  message,
  columns,
  previewError,
  onConfirm,
  onCancel,
  onUndo,
}: {
  message: CopilotMessage;
  columns: readonly Column[];
  previewError: string | null;
  onConfirm: (id: string) => void;
  onCancel: (id: string) => void;
  onUndo: (id: string) => void;
}) {
  if (message.role === "user") {
    return (
      <li className="flex justify-end">
        <div className="max-w-[88%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-primary-foreground">
          <span className="sr-only">You: </span>
          {message.content}
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-start gap-2.5">
      <AssistantAvatar />
      <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2.5">
        <span className="sr-only">Assistant: </span>
        <MessageText text={message.content} />

        {message.result ? <ResultView result={message.result} /> : null}

        {message.parts && message.parts.length > 0 ? (
          <ol className="flex min-w-0 flex-col gap-3" aria-label="Answers">
            {message.parts.map((part, i) => (
              <li key={i} className="flex min-w-0 flex-col gap-2">
                <div className="flex items-start gap-2">
                  <span
                    aria-hidden
                    className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums"
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <MessageText text={part.text} />
                  </div>
                </div>
                <ResultView result={part.result} />
              </li>
            ))}
          </ol>
        ) : null}

        {message.preview ? (
          <PreviewCard
            preview={message.preview}
            state={message.previewState ?? "stale"}
            columns={columns}
            error={previewError}
            onConfirm={() => onConfirm(message.id)}
            onCancel={() => onCancel(message.id)}
          />
        ) : null}

        {message.tabChange ? (
          <TabChangeCard
            change={message.tabChange}
            state={message.previewState ?? "stale"}
            error={previewError}
            onConfirm={() => onConfirm(message.id)}
            onCancel={() => onCancel(message.id)}
          />
        ) : null}

        {message.undo ? (
          <div className="flex flex-wrap items-center gap-2">
            {message.undo.state === "undone" ? (
              <p className="text-xs font-medium text-muted-foreground">Undone. The rows are back as they were.</p>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="h-11 px-3 text-sm lg:h-8"
                disabled={message.undo.state === "undoing"}
                onClick={() => onUndo(message.id)}
              >
                {message.undo.state === "undoing" ? <Loader2 className="animate-spin" aria-hidden /> : <Undo2 aria-hidden />}
                {message.undo.state === "undoing" ? "Undoing…" : "Undo"}
              </Button>
            )}
          </div>
        ) : (
          <AnswerFooter message={message} />
        )}
      </div>
    </li>
  );
}
