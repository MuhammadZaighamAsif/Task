"use client";

import { Loader2, Undo2 } from "lucide-react";
import { AssistantAvatar } from "@/components/assistant/message-item";
import { MessageText } from "@/components/assistant/message-text";
import { Button } from "@/components/ui/button";
import type { Column } from "@/lib/data/types";
import { PreviewCard } from "./preview-card";
import { ResultView } from "./result-view";
import type { CopilotMessage } from "./storage";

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
        ) : null}
      </div>
    </li>
  );
}
