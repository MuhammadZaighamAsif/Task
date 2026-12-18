"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { Suggestion } from "./suggestions";

export function EmptyState({
  title,
  description,
  suggestions,
  onPick,
  footer,
}: {
  title: string;
  description: string;
  suggestions: Suggestion[];
  onPick: (suggestion: Suggestion) => void;
  footer?: "open-tables";
}) {
  return (
    <div className="flex min-h-full flex-col justify-center gap-4 py-2">
      <div className="space-y-1.5 text-center">
        <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/20">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <h3 className="text-base font-semibold tracking-tight text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {suggestions.map((suggestion) => (
          <li key={suggestion.label}>
            <button
              type="button"
              onClick={() => onPick(suggestion)}
              className="flex min-h-11 w-full items-center rounded-lg border border-border bg-background px-3 py-2 text-left text-sm font-medium text-foreground shadow-xs transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {suggestion.label}
            </button>
          </li>
        ))}
      </ul>
      {footer === "open-tables" ? (
        <p className="text-center text-xs text-muted-foreground">
          Want answers about your own data?{" "}
          <Link href="/dashboard/data" className="font-medium text-foreground underline underline-offset-4">
            Open a table
          </Link>{" "}
          and ask from there.
        </p>
      ) : null}
    </div>
  );
}
