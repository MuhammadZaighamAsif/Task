"use client";

import { useEffect, useState } from "react";
import { AssistantAvatar } from "@/components/assistant/message-item";

/**
 * Shown from the moment a question is sent until the answer arrives, so it is
 * always clear the assistant is still working. After a few seconds it counts
 * up, and after a long wait it says so instead of looking stuck.
 */
export function ThinkingIndicator() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="flex items-start gap-2.5">
      <AssistantAvatar />
      <div className="rounded-2xl rounded-tl-md bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="flex items-center gap-1">
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                className="size-1.5 rounded-full bg-primary/70 motion-safe:animate-bounce"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </span>
          <span>Working on your answer…</span>
          {seconds >= 3 ? <span className="tabular-nums">{seconds}s</span> : null}
        </div>
        {seconds >= 15 ? <p className="mt-1 text-xs">Still working. Big sheets can take a little longer.</p> : null}
      </div>
    </div>
  );
}
