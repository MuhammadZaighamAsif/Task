import { siteConfig } from "@/config/site";
import { DATA_HREF } from "./nav";
import type { Plan } from "@/lib/plans";

export type PaletteGroup = "Recent" | "Navigate" | "Spreadsheets" | "Actions" | "Help";

export type ThemeChoice = "light" | "dark" | "system";

export type PaletteAction =
  | { type: "navigate"; href: string }
  | { type: "theme"; theme: ThemeChoice }
  | { type: "copilot" }
  | { type: "signout" };

export type PaletteItem = {
  id: string;
  label: string;
  group: PaletteGroup;
  /** Icon key, resolved by `getNavIcon`. */
  icon: string;
  /** Extra words that should also find this item. */
  keywords: readonly string[];
  action: PaletteAction;
  /** Keyboard shortcut hint, written with `mod` for Ctrl or ⌘ (for example `["mod", "J"]`). */
  shortcut?: readonly string[];
  /** On a "Recent" copy: the id of the item it repeats. */
  sourceId?: string;
};

export const GROUP_ORDER: readonly PaletteGroup[] = ["Recent", "Navigate", "Spreadsheets", "Actions", "Help"];

/** Help articles shown while the search box is empty (the rest appear once you type). */
export const EMPTY_QUERY_HELP_LIMIT = 3;

type PaletteConfig = {
  appNav: readonly { label: string; href: string; icon: string }[];
  primaryAction: { label: string; href: string; description: string };
  help: {
    href: string;
    topics: readonly {
      id: string;
      title: string;
      articles: readonly { q: string }[];
    }[];
  };
};

/** A spreadsheet the palette can open. */
export type PaletteDataset = { slug: string; name: string };

/** Every command the palette offers, in display order. */
export function buildPaletteItems(
  plan: Plan,
  config: PaletteConfig = siteConfig,
  datasets: readonly PaletteDataset[] = [],
): PaletteItem[] {
  const items: PaletteItem[] = [];

  for (const nav of config.appNav) {
    items.push({
      id: `go:${nav.href}`,
      label: nav.label,
      group: "Navigate",
      icon: nav.icon,
      keywords: ["go", "open", "page"],
      action: { type: "navigate", href: nav.href },
    });
  }
  items.push(
    {
      id: "go:help",
      label: "Help center",
      group: "Navigate",
      icon: "LifeBuoy",
      keywords: ["support", "faq", "questions", "contact", "help"],
      action: { type: "navigate", href: config.help.href },
    },
    {
      id: "go:pricing",
      label: "Pricing",
      group: "Navigate",
      icon: "Tag",
      keywords: ["plans", "cost", "price", "compare"],
      action: { type: "navigate", href: "/pricing" },
    },
  );

  for (const dataset of datasets) {
    items.push({
      id: `sheet:${dataset.slug}`,
      label: dataset.name,
      group: "Spreadsheets",
      icon: "Table2",
      keywords: ["spreadsheet", "open", "data", "table", "file"],
      action: { type: "navigate", href: `${DATA_HREF}/${dataset.slug}` },
    });
  }

  items.push({
    id: "action:primary",
    label: config.primaryAction.label,
    group: "Actions",
    icon: "Upload",
    keywords: [config.primaryAction.description, "start", "new", "begin", "import", "excel", "csv", "file"],
    action: { type: "navigate", href: config.primaryAction.href },
  });
  items.push({
    id: "action:ask-ai",
    label: "Ask the AI assistant",
    group: "Actions",
    icon: "MessageSquare",
    keywords: ["chat", "question", "copilot", "help me", "assistant"],
    action: { type: "copilot" },
    shortcut: ["mod", "J"],
  });
  if (plan === "free") {
    items.push({
      id: "action:upgrade",
      label: "Upgrade to Pro",
      group: "Actions",
      icon: "Rocket",
      keywords: ["plan", "subscribe", "limits", "more", "pay"],
      action: { type: "navigate", href: "/pricing" },
    });
  }
  items.push(
    {
      id: "action:billing",
      label: "Update card or cancel",
      group: "Actions",
      icon: "CreditCard",
      keywords: ["billing", "invoice", "invoices", "payment", "card", "subscription", "cancel", "receipt"],
      action: { type: "navigate", href: "/dashboard/billing" },
    },
    {
      id: "action:theme-light",
      label: "Theme: Light",
      group: "Actions",
      icon: "Sun",
      keywords: ["appearance", "mode", "bright"],
      action: { type: "theme", theme: "light" },
    },
    {
      id: "action:theme-dark",
      label: "Theme: Dark",
      group: "Actions",
      icon: "Moon",
      keywords: ["appearance", "mode", "night"],
      action: { type: "theme", theme: "dark" },
    },
    {
      id: "action:theme-system",
      label: "Theme: System",
      group: "Actions",
      icon: "Monitor",
      keywords: ["appearance", "mode", "auto", "device"],
      action: { type: "theme", theme: "system" },
    },
    {
      id: "action:signout",
      label: "Sign out",
      group: "Actions",
      icon: "LogOut",
      keywords: ["log out", "logout", "exit", "leave"],
      action: { type: "signout" },
    },
  );

  for (const topic of config.help.topics) {
    topic.articles.forEach((article, index) => {
      items.push({
        id: `help:${topic.id}:${index}`,
        label: article.q,
        group: "Help",
        icon: "CircleHelp",
        keywords: [topic.title],
        action: { type: "navigate", href: `${config.help.href}#${topic.id}` },
      });
    });
  }

  return items;
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Lower is better. `null` when the item does not match every word of the query. */
function scoreItem(item: PaletteItem, tokens: readonly string[]): number | null {
  const label = normalize(item.label);
  const extra = normalize(item.keywords.join(" "));
  let total = 0;
  for (const token of tokens) {
    if (label.startsWith(token)) total += 0;
    else if (label.includes(` ${token}`)) total += 1;
    else if (label.includes(token)) total += 2;
    else if (extra.includes(token)) total += 3;
    else return null;
  }
  return total;
}

/**
 * Case-insensitive substring search over label + keywords. Every word you type
 * must match. Better matches (label starts with the word) come first; ties keep
 * their original order. A blank query returns everything.
 */
export function filterItems(items: readonly PaletteItem[], query: string): PaletteItem[] {
  const tokens = normalize(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return [...items];
  const scored: { item: PaletteItem; score: number; index: number }[] = [];
  items.forEach((item, index) => {
    const score = scoreItem(item, tokens);
    if (score !== null) scored.push({ item, score, index });
  });
  scored.sort((a, b) => a.score - b.score || a.index - b.index);
  return scored.map((s) => s.item);
}

export type PaletteSection = { group: PaletteGroup; items: PaletteItem[] };

/** How many recently used commands the palette remembers and lists first. */
export const RECENT_COMMAND_LIMIT = 3;

/** Commands that are not worth jumping back to. */
function isRecordable(item: PaletteItem): boolean {
  return item.group !== "Recent" && item.action.type !== "signout";
}

/** The id to remember when `item` is run (a "Recent" copy stands for its source). */
export function recentIdOf(item: PaletteItem): string | null {
  return item.sourceId ?? (isRecordable(item) ? item.id : null);
}

/** `id` moved to the front of the remembered ids, without duplicates, capped at the limit. */
export function pushRecent(ids: readonly string[], id: string, limit = RECENT_COMMAND_LIMIT): string[] {
  return [id, ...ids.filter((existing) => existing !== id)].slice(0, limit);
}

/** Remembered ids from their stored JSON. Anything malformed is ignored. */
export function parseRecent(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is string => typeof entry === "string").slice(0, RECENT_COMMAND_LIMIT);
  } catch {
    return [];
  }
}

/**
 * What the palette shows for a query, grouped in display order. With a blank
 * query the recently used commands come first (moved out of their own group, so
 * nothing is listed twice) and only a few Help articles are listed, so the list
 * stays short.
 */
export function searchPalette(items: readonly PaletteItem[], query: string, recentIds: readonly string[] = []): PaletteSection[] {
  const matches = filterItems(items, query);
  const blank = normalize(query) === "";

  const byId = new Map(items.map((item) => [item.id, item]));
  const recent: PaletteItem[] = blank
    ? recentIds.flatMap((id) => {
        const item = byId.get(id);
        return item && isRecordable(item) ? [{ ...item, id: `recent:${item.id}`, group: "Recent" as const, sourceId: item.id }] : [];
      })
    : [];
  const recentSources = new Set(recent.map((item) => item.sourceId));

  return GROUP_ORDER.map((group) => {
    if (group === "Recent") return { group, items: recent };
    const inGroup = matches.filter((item) => item.group === group && !recentSources.has(item.id));
    return { group, items: blank && group === "Help" ? inGroup.slice(0, EMPTY_QUERY_HELP_LIMIT) : inGroup };
  }).filter((section) => section.items.length > 0);
}

/** The sections as one flat list: the order used for arrow-key navigation. */
export function flattenSections(sections: readonly PaletteSection[]): PaletteItem[] {
  return sections.flatMap((section) => section.items);
}

/** Next active index for an arrow key, wrapping at both ends. */
export function moveIndex(current: number, delta: 1 | -1, length: number): number {
  if (length <= 0) return 0;
  return (current + delta + length) % length;
}

export type ShortcutInput = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  /** True when focus is in an input, textarea, select or contenteditable element. */
  inEditableField: boolean;
};

/**
 * What a key press should do to the palette: `Ctrl/⌘ + K` toggles it anywhere,
 * `/` opens it only when the user is not typing in a field.
 */
export function paletteShortcut(input: ShortcutInput): "toggle" | "open" | null {
  const key = input.key.toLowerCase();
  if (key === "k" && (input.ctrlKey || input.metaKey) && !input.altKey) return "toggle";
  if (key === "/" && !input.ctrlKey && !input.metaKey && !input.altKey && !input.inEditableField) return "open";
  return null;
}
