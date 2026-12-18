export const MAX_TITLE_LENGTH = 80;
const AUTO_TITLE_LENGTH = 60;
export const DEFAULT_TITLE = "New chat";

/** Collapse whitespace and cap a user-typed title; null when nothing is left. */
export function normalizeTitle(input: string): string | null {
  const title = input.replace(/\s+/g, " ").trim();
  if (!title) return null;
  return title.length > MAX_TITLE_LENGTH ? `${title.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…` : title;
}

function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A short title from a user's first message: ~60 characters, cut at a word, sentence-cased. */
export function titleFromText(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return DEFAULT_TITLE;
  if (flat.length <= AUTO_TITLE_LENGTH) return sentenceCase(flat);
  const cut = flat.slice(0, AUTO_TITLE_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  // Cut at a word unless that would throw away most of the title.
  const head = lastSpace > AUTO_TITLE_LENGTH / 2 ? cut.slice(0, lastSpace) : cut;
  return `${sentenceCase(head.replace(/[\s,.;:!?-]+$/, ""))}…`;
}

/** Title for a conversation: its first user message. Only reads `role` and `content`. */
export function titleFromMessages(messages: readonly { role: string; content: string }[]): string {
  const first = messages.find((m) => m.role === "user");
  return first ? titleFromText(first.content) : DEFAULT_TITLE;
}
