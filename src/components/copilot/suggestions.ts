import type { Column } from "@/lib/data/types";

export type Suggestion = {
  label: string;
  /** Text placed in the composer (and sent right away when `send` is true). */
  text: string;
  send: boolean;
};

const CATEGORY_HINT = /status|state|stage|category|type|plan|city|country|region|department|supplier/i;
const EMAIL_HINT = /e-?mail/i;

function pick(columns: readonly Column[], test: (column: Column) => boolean): Column | undefined {
  return columns.find(test);
}

/** Another sheet the person picked for this conversation. */
export type OtherSheet = { name: string; columns: readonly Column[] };

const normalizeLabel = (label: string) => label.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** A column both sheets have (same label), the best thing to match rows on. */
function sharedColumn(columns: readonly Column[], other: OtherSheet): Column | undefined {
  const theirs = new Set(other.columns.map((c) => normalizeLabel(c.label)));
  return columns.find((c) => theirs.has(normalizeLabel(c.label)));
}

/** Ideas for comparing the open sheet with the first extra sheet; the wording names the sheet and, when found, the shared column. */
export function buildCompareSuggestions(columns: readonly Column[], others: readonly OtherSheet[]): Suggestion[] {
  const other = others[0];
  if (!other) return [];
  const shared = sharedColumn(columns, other);
  const by = shared ? ` by ${shared.label}` : "";
  // Without a shared column the model has to be told which one, so the text goes to the composer to edit.
  const send = Boolean(shared);
  return [
    { label: `Rows with no match in ${other.name}`, text: `Which rows here have no match in "${other.name}"${by}?`, send },
    { label: `Rows that are also in ${other.name}`, text: `Which rows here also appear in "${other.name}"${by}?`, send },
    { label: `Only in ${other.name}`, text: `How many values in "${other.name}"${by} are not in this sheet?`, send },
  ];
}

/** Starter questions built from the table's own column names, so they always make sense for it. */
export function buildSuggestions(columns: readonly Column[], others: readonly OtherSheet[] = []): Suggestion[] {
  if (others.length > 0) {
    const [first] = buildSuggestions(columns);
    return [...buildCompareSuggestions(columns, others), ...(first ? [first] : [])].slice(0, 4);
  }

  const category =
    pick(columns, (c) => c.type === "text" && (CATEGORY_HINT.test(c.key) || CATEGORY_HINT.test(c.label))) ??
    pick(columns, (c) => c.type === "text");
  const amount = pick(columns, (c) => c.type === "currency") ?? pick(columns, (c) => c.type === "number");
  const email =
    pick(columns, (c) => c.type === "email") ?? pick(columns, (c) => EMAIL_HINT.test(c.key) || EMAIL_HINT.test(c.label));
  const missing = email ?? columns.find((c) => c !== category) ?? columns[0];
  const identity = columns.find((c) => c !== category && c.type === "text") ?? columns[0];

  const out: Suggestion[] = [];

  out.push(
    category
      ? { label: `How many rows are there by ${category.label}?`, text: `How many rows are there by ${category.label}?`, send: true }
      : { label: "How many rows are in this table?", text: "How many rows are in this table?", send: true },
  );

  out.push(
    amount
      ? { label: `Show the top 5 by ${amount.label}`, text: `Show the top 5 rows by ${amount.label}`, send: true }
      : { label: "Show me the first 5 rows", text: "Show me the first 5 rows", send: true },
  );

  if (missing) {
    out.push({ label: `Find rows with missing ${missing.label}`, text: `Find rows with missing ${missing.label}`, send: true });
  }

  if (category && identity) {
    out.push({
      label: `Change a ${category.label}…`,
      text: `Mark ${identity.label} "…" as ${category.label} "…"`,
      send: false,
    });
  } else if (columns[0]) {
    out.push({ label: "Add a new row…", text: "Add a new row with ", send: false });
  }

  return out.slice(0, 4);
}

export const GENERAL_SUGGESTIONS: Suggestion[] = [
  { label: "Summarise this text for me", text: "Summarise this text for me:\n\n", send: false },
  { label: "Write a polite follow-up email", text: "Write a polite follow-up email about ", send: false },
  { label: "Explain a concept simply", text: "Explain this in simple terms: ", send: false },
  { label: "How do I clean up messy data?", text: "How do I clean up messy data in a spreadsheet?", send: true },
];
