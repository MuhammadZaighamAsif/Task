"use client";

import { useId, useRef, useState } from "react";
import type { CellValue, Column } from "@/lib/data/types";
import { cellToInput, cellValuesEqual, parseInput } from "./format";
import { TypedInput } from "./field";

/**
 * Inline editor for one cell. Enter saves, Escape cancels, leaving the cell
 * saves a valid change. Problems are shown right under the field.
 */
export function CellEditor({
  column,
  initial,
  onCommit,
  onCancel,
}: {
  column: Column;
  initial: CellValue | undefined;
  onCommit: (value: CellValue) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(() => cellToInput(initial, column.type));
  const [error, setError] = useState<string | null>(null);
  const finished = useRef(false);
  const errorId = useId();

  function finish(mode: "enter" | "blur") {
    if (finished.current) return;
    const parsed = parseInput(text, column.type);
    if (!parsed.ok) {
      if (mode === "blur") {
        finished.current = true;
        onCancel();
      } else {
        setError(parsed.error);
      }
      return;
    }
    finished.current = true;
    if (cellValuesEqual(parsed.value, initial)) onCancel();
    else onCommit(parsed.value);
  }

  return (
    <div className="flex min-w-[9rem] flex-col gap-1">
      <TypedInput
        column={column}
        value={text}
        autoFocus
        aria-label={`Edit ${column.label}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="h-8 py-0 text-sm"
        onChange={(value) => {
          setText(value);
          setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            finish("enter");
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            finished.current = true;
            onCancel();
          }
        }}
        onBlur={() => finish("blur")}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
