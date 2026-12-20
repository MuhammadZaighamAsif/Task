"use client";

import { Check, Hourglass, Loader2, Undo2 } from "lucide-react";
import { AssistantAvatar, CopyButton } from "@/components/assistant/message-item";
import { MessageText } from "@/components/assistant/message-text";
import { Button } from "@/components/ui/button";
import type { Column } from "@/lib/data/types";
import { buildFollowUps } from "./follow-ups";
import { PreviewCard } from "./preview-card";
import { resultToText } from "./result-text";
import type { Suggestion } from "./suggestions";
import { TabChangeCard } from "./tab-change-card";
import { ResultView } from "./result-view";
import type { CopilotMessage } from "./storage";

function takenLabel(ms: number | undefined): string | null {
  if (ms === undefined) return null;
  return ms < 950 ? "under a second" : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)}s`;
}

/** Everything worth pasting elsewhere: the sentence, then each computed table or number as plain text. */
function plainText(message: CopilotMessage): string {
  const parts = message.parts ?? [];
  return [
    message.content,
    message.result ? resultToText(message.result) : "",
    ...parts.flatMap((part) => [part.text, resultToText(part.result)]),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Where an answer's content came from, so a reader knows how far to trust it. */
function sourceLabel(message: CopilotMessage): string {
  if (message.result || message.parts?.length) return "Calculated from your data";
  if (message.preview || message.tabChange) return "Proposed change";
  return "Explanation";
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
          <span>
            {sourceLabel(message)}
            {took ? ` · ${took}` : ""}
          </span>
        </p>
      )}
      <CopyButton text={plainText(message)} />
    </div>
  );
}

/** "What next?" chips under the newest answer. Each one sends a complete question. */
function FollowUps({ chips, onPick }: { chips: Suggestion[]; onPick: (suggestion: Suggestion) => void }) {
  if (chips.length === 0) return null;
  return (
    <div role="group" aria-label="Suggested follow-up questions" className="flex flex-wrap gap-1.5 pt-0.5">
      {chips.map((chip) => (
        <button
          key={chip.text}
          type="button"
          onClick={() => onPick(chip)}
          className="inline-flex min-h-11 items-center rounded-full border border-border bg-background px-3 py-1.5 text-left text-xs font-medium text-foreground shadow-xs transition-colors outline-none hover:border-primary/40 hover:bg-primary/5 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 lg:min-h-8"
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}

const ARRIVE = "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-200";

export function CopilotMessageItem({
  message,
  columns,
  previewError,
  isLatest = false,
  canAsk = false,
  onAsk,
  onConfirm,
  onCancel,
  onUndo,
}: {
  message: CopilotMessage;
  columns: readonly Column[];
  previewError: string | null;
  /** The newest message: only its answer offers follow-up questions. */
  isLatest?: boolean;
  /** Questions can be sent right now (not waiting for an answer, not out of messages). */
  canAsk?: boolean;
  onAsk?: (suggestion: Suggestion) => void;
  onConfirm: (id: string) => void;
  onCancel: (id: string) => void;
  onUndo: (id: string) => void;
}) {
  if (message.role === "user") {
    return (
      <li className={`flex justify-end ${ARRIVE}`}>
        <div className="max-w-[88%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-primary-foreground">
          <span className="sr-only">You: </span>
          {message.content}
        </div>
      </li>
    );
  }

  const followUps = isLatest && canAsk && onAsk ? buildFollowUps(message, columns) : [];

  return (
    <li className={`flex items-start gap-2.5 ${ARRIVE}`}>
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

        {onAsk ? <FollowUps chips={followUps} onPick={onAsk} /> : null}
      </div>
    </li>
  );
}
