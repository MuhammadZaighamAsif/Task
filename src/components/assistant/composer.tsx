"use client";

import { useId, type KeyboardEvent, type RefObject } from "react";
import { ArrowUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { USAGE_LABELS, type Plan } from "@/lib/plans";
import { ASSISTANT_LIMITS } from "@/lib/ai/assistant";
import { cn } from "@/lib/utils";

const COUNTER_FROM = Math.floor(ASSISTANT_LIMITS.maxContentLength * 0.8);

function UsageMeter({ plan, used, max }: { plan: Plan; used: number; max: number }) {
  if (plan === "pro") {
    return <p className="text-xs text-muted-foreground">Pro plan: generous daily limits apply.</p>;
  }
  const left = Math.max(0, max - used);
  const low = left <= 3;
  return (
    <p className="text-xs text-muted-foreground tabular-nums">
      <span className={cn(low && "font-medium text-foreground")}>
        {left} of {max}
      </span>{" "}
      {USAGE_LABELS.npc_message} left today
    </p>
  );
}

export function Composer({
  value,
  onChange,
  onSend,
  sending,
  inputRef,
  plan,
  used,
  max,
  placeholder = "Ask anything…",
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sending: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  plan: Plan;
  used: number;
  max: number;
  placeholder?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const length = value.trim().length;
  const tooLong = value.length > ASSISTANT_LIMITS.maxContentLength;
  const canSend = length > 0 && !tooLong && !sending;

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSend) onSend();
  }

  return (
    <form
      method="post"
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend();
      }}
    >
      <UsageMeter plan={plan} used={used} max={max} />
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="sr-only">
            Your message
          </label>
          <Textarea
            id={id}
            ref={inputRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            rows={1}
            aria-describedby={hintId}
            aria-invalid={tooLong || undefined}
            className="max-h-40 min-h-11 resize-none overflow-y-auto rounded-xl bg-background px-3.5 py-2.5"
          />
        </div>
        <Button type="submit" size="icon" className="size-11 shrink-0 rounded-xl" disabled={!canSend} aria-label="Send message">
          {sending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ArrowUp className="size-5" aria-hidden />}
        </Button>
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <p id={hintId}>Enter to send, Shift+Enter for a new line.</p>
        {value.length >= COUNTER_FROM ? (
          <p className={cn("shrink-0 tabular-nums", tooLong && "font-medium text-destructive")}>
            {value.length.toLocaleString("en-US")} / {ASSISTANT_LIMITS.maxContentLength.toLocaleString("en-US")}
            {tooLong ? " (too long)" : ""}
          </p>
        ) : null}
      </div>
    </form>
  );
}
