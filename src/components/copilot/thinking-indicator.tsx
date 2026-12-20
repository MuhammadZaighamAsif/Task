"use client";

import { useEffect, useState } from "react";
import { AssistantAvatar } from "@/components/assistant/message-item";
import { cn } from "@/lib/utils";

/** What the assistant does with a question about a sheet, in order: the same steps as the product's own explanation. */
const DATA_STEPS = [
  { from: 0, text: "Understanding your question…" },
  { from: 2, text: "Planning how to work it out…" },
  { from: 6, text: "Calculating from your rows…" },
] as const;

const GENERAL_STEPS = [{ from: 0, text: "Thinking…" }] as const;

/** The step to show after `seconds`: the last one whose start time has passed. */
export function stepAt(steps: readonly { from: number; text: string }[], seconds: number): number {
  let current = 0;
  steps.forEach((step, index) => {
    if (seconds >= step.from) current = index;
  });
  return current;
}

/**
 * Shown from the moment a question is sent until the answer arrives, so it is always clear the
 * assistant is still working. For a sheet it walks through the real stages (the model plans, code
 * calculates); after a few seconds it counts up, and after a long wait it says so instead of looking stuck.
 */
export function ThinkingIndicator({ about = "data" }: { about?: "data" | "general" }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const steps = about === "data" ? DATA_STEPS : GENERAL_STEPS;
  const current = stepAt(steps, seconds);

  return (
    <div className="flex items-start gap-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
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
          <span>{steps[current].text}</span>
          {seconds >= 3 ? <span className="tabular-nums">{seconds}s</span> : null}
        </div>
        {steps.length > 1 ? (
          <ol aria-hidden="true" className="mt-2 flex items-center gap-1.5">
            {steps.map((step, index) => (
              <li
                key={step.text}
                className={cn(
                  "h-1 w-8 rounded-full transition-colors duration-300",
                  index < current ? "bg-primary" : index === current ? "bg-primary/60 motion-safe:animate-pulse" : "bg-border",
                )}
              />
            ))}
          </ol>
        ) : null}
        {seconds >= 15 ? <p className="mt-1.5 text-xs">Still working. Big sheets can take a little longer.</p> : null}
      </div>
    </div>
  );
}
