"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, FileSpreadsheet, Loader2, Lock, UploadCloud } from "lucide-react";
import { track } from "@/lib/analytics";
import { checkPublicFile } from "@/lib/public-health/check-file";
import type { PublicHealthResult } from "@/lib/public-health/summary";
import { cn } from "@/lib/utils";
import { HealthResults } from "./health-results";

type State =
  | { kind: "idle" }
  | { kind: "checking"; filename: string }
  | { kind: "done"; result: PublicHealthResult };

/** Friendly message for a failed request: the server's own message when it sent one. */
async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === "string" && body.message) return body.message;
  } catch {
    // not JSON (for example a proxy error page)
  }
  if (response.status === 413) return "That file is too large for the free check (2 MB maximum).";
  if (response.status === 429) return "You've run the free check a few times already. Please try again later.";
  return "Something went wrong while checking that file. Please try again.";
}

export function HealthChecker() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);

  // Move focus to the results so keyboard and screen reader users land on them.
  useEffect(() => {
    if (state.kind === "done") resultRef.current?.focus();
  }, [state.kind]);
  useEffect(() => () => abort.current?.abort(), []);

  const busy = state.kind === "checking";

  async function run(file: File) {
    const problem = checkPublicFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setState({ kind: "checking", filename: file.name });
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/public/health-check", { method: "POST", body, signal: controller.signal });
      if (!response.ok) throw new Error(await errorMessage(response));
      const data = (await response.json()) as { result?: PublicHealthResult };
      if (!data.result) throw new Error("Something went wrong while checking that file. Please try again.");
      track("public_health_check");
      setState({ kind: "done", result: data.result });
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error && e.message ? e.message : "We couldn't reach the server. Check your connection and try again.");
      setState({ kind: "idle" });
    }
  }

  function pick(files: FileList | null) {
    const file = files?.[0];
    if (file) void run(file);
  }

  if (state.kind === "done") {
    return (
      <div ref={resultRef} tabIndex={-1} aria-label="Your health check results" className="outline-none">
        <HealthResults
          result={state.result}
          onReset={() => {
            setState({ kind: "idle" });
            setError(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        type="file"
        accept=".xlsx,.csv"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          pick(event.target.files);
          // Allow choosing the same file again after an error.
          event.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!busy) pick(event.dataTransfer.files);
        }}
        aria-describedby="health-hint"
        className={cn(
          "flex min-h-56 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border bg-card px-4 py-10 text-center outline-none transition-colors",
          "hover:border-primary/60 hover:bg-primary/5 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-wait",
          dragging && "border-primary bg-primary/10",
          error && !busy && "border-destructive/60",
        )}
      >
        {state.kind === "checking" ? (
          <>
            <Loader2 aria-hidden="true" className="size-8 animate-spin text-primary motion-reduce:animate-none" />
            <span role="status" className="text-base font-medium text-foreground">
              Checking {state.filename}…
            </span>
            <span className="text-sm text-muted-foreground">This usually takes a few seconds.</span>
          </>
        ) : (
          <>
            <span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
              {dragging ? <FileSpreadsheet aria-hidden="true" className="size-6" /> : <UploadCloud aria-hidden="true" className="size-6" />}
            </span>
            <span className="text-base font-medium text-foreground">
              {dragging ? "Drop to check it" : "Drop your spreadsheet here, or tap to choose a file"}
            </span>
            <span id="health-hint" className="text-sm text-muted-foreground">
              Excel (.xlsx) or CSV, up to 2 MB. We read the first sheet and check the first 2,000 rows.
            </span>
          </>
        )}
      </button>

      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}

      <p className="flex items-start justify-center gap-2 text-center text-sm text-muted-foreground">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>Processed in memory and discarded. Never used to train AI.</span>
      </p>
    </div>
  );
}
