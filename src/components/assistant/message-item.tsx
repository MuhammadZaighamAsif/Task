"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MessageText } from "./message-text";
import type { ChatMessage } from "./storage";

export function AssistantAvatar() {
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/20"
    >
      <Sparkles className="size-4" />
    </span>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  }

  return (
    <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-muted-foreground" onClick={copy}>
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? "Copied" : "Copy"}
      <span className="sr-only"> this answer</span>
    </Button>
  );
}

export function MessageItem({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <li className="flex justify-end">
        <div className="max-w-[88%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-primary-foreground sm:max-w-[80%]">
          <span className="sr-only">You: </span>
          {message.content}
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-start gap-3">
      <AssistantAvatar />
      <div className="flex min-w-0 max-w-[92%] flex-col items-start gap-1 sm:max-w-[85%]">
        <span className="sr-only">Assistant: </span>
        <MessageText text={message.content} />
        <CopyButton text={message.content} />
      </div>
    </li>
  );
}
