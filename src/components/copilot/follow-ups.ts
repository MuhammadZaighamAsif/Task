import type { Column, QueryResult } from "@/lib/data/types";
import type { Suggestion } from "./suggestions";

/**
 * "What next?" chips under an answer. They are built here from the computed result and the
 * table's own columns: no extra AI call, nothing invented, and every chip is a complete question
 * (it names the filters), so it still makes sense if the model sees only the text of the chat.
 */

export const MAX_FOLLOW_UPS = 3;

const CATEGORY_HINT = /status|state|stage|category|type|plan|city|country|region|department|supplier|customer|owner/i;
const MAX_KEY_LENGTH = 40;

const isMeasure = (c: Column) => c.type === "currency" || c.type === "number";
const isCategory = (c: Column) => c.type === "text" || c.type === "boolean";

/** Does the sentence already talk about this column? Then breaking it down by that column would repeat itself. */
function mentions(text: string, column: Column): boolean {
  return text.toLowerCase().includes(column.label.toLowerCase());
}

/** The best column to split by: a category-like text column the sentence has not used yet. */
function pickCategory(columns: readonly Column[], used: string, skip: ReadonlySet<string> = new Set()): Column | undefined {
  const candidates = columns.filter((c) => isCategory(c) && !skip.has(c.key) && !mentions(used, c));
  return candidates.find((c) => CATEGORY_HINT.test(c.key) || CATEGORY_HINT.test(c.label)) ?? candidates[0];
}

function pickMeasure(columns: readonly Column[], used: string): Column | undefined {
  return columns.find((c) => isMeasure(c) && !mentions(used, c));
}

function ask(text: string, label = text): Suggestion {
  return { label, text, send: true };
}

/** A group key as it should appear inside a question: short, with no characters that end a quoted value. */
function quoteKey(key: string): string | null {
  const clean = key.replace(/["\n\r]+/g, " ").replace(/\s+/g, " ").trim();
  return clean && clean.length <= MAX_KEY_LENGTH ? `"${clean}"` : null;
}

function forResult(result: QueryResult, columns: readonly Column[]): Suggestion[] {
  switch (result.kind) {
    case "value": {
      const out: Suggestion[] = [];
      const category = pickCategory(columns, result.label);
      if (category) {
        out.push(ask(`${result.label}, broken down by ${category.label}`, `Break this down by ${category.label}`));
      }
      // The "Show these rows in the table" button covers this when the table can show the same filters.
      const tableCanShow = result.where !== undefined && result.where.filters.every((filter) => filter.op !== "in");
      if (!tableCanShow && (result.matched ?? 1) > 0 && /where /i.test(result.label)) {
        out.push(ask(`Show the rows behind: ${result.label}`, "Show the rows behind this"));
      }
      return out;
    }
    case "groups": {
      const out: Suggestion[] = [];
      const group = result.groupColumn;
      const [top] = result.groups;
      // A date bucket ("2026-03") is not a value someone can filter on, so it gets no "show only" chip.
      if (group && !group.bucket && top && typeof top.key === "string") {
        const key = quoteKey(top.key);
        if (key) out.push(ask(`Show the rows where ${group.label} is ${key}`, `Show only ${top.key}`));
      }
      if (group) {
        const marker = ` by ${group.label}`;
        const at = result.label.lastIndexOf(marker);
        const base = at > 0 ? result.label.slice(0, at) : null;
        const other = base ? pickCategory(columns, result.label, new Set()) : undefined;
        if (base && other) out.push(ask(`${base} by ${other.label}`, `Split by ${other.label} instead`));
      }
      return out;
    }
    case "rows": {
      if (result.total <= 1) return [];
      const out: Suggestion[] = [];
      const scope = result.scope ? ` where ${result.scope}` : "";
      const used = result.scope ?? "";
      const measure = pickMeasure(columns, used);
      if (measure) out.push(ask(`Total ${measure.label}${scope}`, `Add up ${measure.label}`));
      const category = pickCategory(columns, used);
      if (category) out.push(ask(`Number of rows${scope} by ${category.label}`, `Count by ${category.label}`));
      return out;
    }
    case "compare":
      return [];
  }
}

/**
 * Up to three follow-up questions for the answer a person just read. The last part of a multi-part
 * answer is used, because that is what they read last. Returns nothing when there is no computed result.
 */
export function buildFollowUps(
  message: { result?: QueryResult; parts?: readonly { result: QueryResult }[] },
  columns: readonly Column[],
): Suggestion[] {
  const result = message.parts?.length ? message.parts[message.parts.length - 1].result : message.result;
  if (!result || columns.length === 0) return [];
  const seen = new Set<string>();
  return forResult(result, columns)
    .filter((s) => (seen.has(s.text) ? false : (seen.add(s.text), true)))
    .slice(0, MAX_FOLLOW_UPS);
}
