"use client";

import { useRef, useState } from "react";
import { AlertCircle, FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBytes } from "./format";
import type { CreationState } from "./use-dataset-creation";

type Props = {
  state: CreationState;
  error: string | null;
  onFile: (file: File) => void;
  /** Smaller layout used once the person already has spreadsheets. */
  compact?: boolean;
  /** Ref the page header's Upload button uses to open the same file picker. */
  inputRef?: React.RefObject<HTMLInputElement | null>;
  /** Tell the person about a problem with what they dropped (more than one file). */
  onProblem?: (message: string) => void;
  /** When set, a click shows this (the upgrade prompt) instead of opening the file picker. */
  onBlocked?: () => void;
};

export function UploadDropzone({ state, error, onFile, compact = false, inputRef, onProblem, onBlocked }: Props) {
  const localRef = useRef<HTMLInputElement>(null);
  const fileInput = inputRef ?? localRef;
  const [dragging, setDragging] = useState(false);
  const uploading = state.kind === "uploading";
  const busy = state.kind !== "idle";

  function pick(files: FileList | null) {
    if (files && files.length > 1) {
      onProblem?.("Please add one file at a time.");
      return;
    }
    const file = files?.[0];
    if (file) onFile(file);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={fileInput}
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
        onClick={() => (onBlocked ? onBlocked() : fileInput.current?.click())}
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
        aria-describedby="dropzone-hint"
        className={cn(
          "group flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-card px-4 text-center transition-colors outline-none motion-reduce:transition-none",
          "hover:border-primary/60 hover:bg-primary/5 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-wait",
          compact ? "min-h-28 py-5" : "min-h-56 py-10",
          dragging && "border-solid border-primary bg-primary/10 ring-4 ring-primary/15",
          error && !busy && "border-destructive/60",
        )}
      >
        {uploading ? (
          <>
            <Loader2 aria-hidden="true" className="size-8 animate-spin text-primary" />
            <span className="flex flex-col gap-0.5">
              <span className="text-base font-medium text-foreground" role="status">
                {state.phase === "opening" ? "Opening your spreadsheet…" : state.sheets && state.sheets > 1 ? `Importing ${state.sheets} sheets…` : "Reading your file…"}
              </span>
              <span className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
                <FileSpreadsheet aria-hidden="true" className="size-4" />
                <span className="max-w-[16rem] truncate">{state.name}</span>
                <span className="tabular-nums">· {formatBytes(state.size)}</span>
              </span>
            </span>
            <span aria-hidden="true" className="h-1 w-48 max-w-full overflow-hidden rounded-full bg-muted">
              <span className="block h-full w-1/2 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
            </span>
          </>
        ) : (
          <>
            <span
              className={cn(
                "grid place-items-center rounded-full bg-primary/10 text-primary transition-transform group-hover:scale-105",
                compact ? "size-10" : "size-14",
              )}
            >
              <UploadCloud aria-hidden="true" className={compact ? "size-5" : "size-7"} />
            </span>
            <span className="flex flex-col gap-1">
              <span className={cn("font-medium text-foreground", compact ? "text-sm" : "text-lg")}>
                {dragging ? "Release to upload" : compact ? "Upload another spreadsheet" : "Drop your spreadsheet here, or click to choose a file"}
              </span>
              <span id="dropzone-hint" className="flex flex-col items-center gap-1.5 text-sm text-muted-foreground">
                <span className="flex flex-wrap items-center justify-center gap-1.5">
                  <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">.xlsx</span>
                  <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">.csv</span>
                  <span>up to 5 MB, one file at a time</span>
                </span>
                {compact ? null : (
                  <span>
                    Put your column names in the first row. If a workbook has several sheets, you choose which to import. Formulas become their current values; formatting isn&apos;t kept.
                  </span>
                )}
              </span>
            </span>
          </>
        )}
      </button>
      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
