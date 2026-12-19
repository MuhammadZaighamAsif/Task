"use client";

import { useId, useRef, useState } from "react";
import type { CellValue, Column } from "@/lib/data/types";
import { cellToInput, cellValuesEqual, parseInput } from "./format";
import { TypedInput } from "./field";

export type CellMove = "down" | "right";

/**
 * Inline editor for one cell. Enter saves and moves down, Tab saves and moves right, Escape cancels, leaving the cell
 * saves a valid change. Problems are shown right under the field.
 */
export function CellEditor({
  column,
  initial,
  seed,
  onCommit,
  onCancel,
}: {
  column: Column;
  initial: CellValue | undefined;
  /** Text typed to start the edit (like typing on a selected cell): replaces the old value. */
  seed?: string;
  /** `move` says where the cursor should go next: Enter goes down, Tab goes right (like a spreadsheet). */
  onCommit: (value: CellValue, move?: CellMove) => void;
  onCancel: (move?: CellMove) => void;
}) {
  const [text, setText] = useState(() => seed ?? cellToInput(initial, column.type));
  const [error, setError] = useState<string | null>(null);
  const finished = useRef(false);
  const errorId = useId();

  function finish(mode: "enter" | "blur", move?: CellMove) {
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
    if (cellValuesEqual(parsed.value, initial)) onCancel(move);
    else onCommit(parsed.value, move);
  }

  return (
    <div className="flex min-w-[9rem] flex-col gap-1">
      <TypedInput
        column={column}
        value={text}
        autoFocus
        onFocus={(event) => {
          const target = event.target;
          if (target instanceof HTMLInputElement && target.type !== "date") {
            // Typing replaces the old value; with a typed first character the caret goes after it.
            if (seed !== undefined) target.setSelectionRange(seed.length, seed.length);
            else target.select();
          }
        }}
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
            finish("enter", "down");
          } else if (event.key === "Tab" && !event.shiftKey) {
            event.preventDefault();
            finish("enter", "right");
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
