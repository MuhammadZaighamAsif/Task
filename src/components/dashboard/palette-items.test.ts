import { describe, expect, it } from "vitest";
import { siteConfig } from "@/config/site";
import {
  EMPTY_QUERY_HELP_LIMIT,
  buildPaletteItems,
  filterItems,
  flattenSections,
  moveIndex,
  paletteShortcut,
  parseRecent,
  pushRecent,
  recentIdOf,
  searchPalette,
} from "./palette-items";

const free = buildPaletteItems("free");
const pro = buildPaletteItems("pro");
const labels = (items: readonly { label: string }[]) => items.map((i) => i.label);

describe("buildPaletteItems", () => {
  it("includes every app nav item, help center and pricing under Navigate", () => {
    const navigate = labels(free.filter((i) => i.group === "Navigate"));
    for (const nav of siteConfig.appNav) expect(navigate).toContain(nav.label);
    expect(navigate).toContain("Help center");
    expect(navigate).toContain("Pricing");
  });

  it("offers the primary action and links it to its href", () => {
    const item = free.find((i) => i.id === "action:primary");
    expect(item?.label).toBe(siteConfig.primaryAction.label);
    expect(item?.action).toEqual({ type: "navigate", href: siteConfig.primaryAction.href });
  });

  it("opens the AI assistant through the copilot action", () => {
    expect(free.find((i) => i.id === "action:ask-ai")?.action).toEqual({ type: "copilot" });
  });

  it("never links to the removed assistant page", () => {
    const hrefs = free.flatMap((i) => (i.action.type === "navigate" ? [i.action.href] : []));
    expect(hrefs.some((h) => h.includes("/dashboard/assistant"))).toBe(false);
  });

  it("shows Upgrade to Pro only for free users", () => {
    expect(labels(free)).toContain("Upgrade to Pro");
    expect(labels(pro)).not.toContain("Upgrade to Pro");
    expect(labels(pro)).toContain("Update card or cancel");
  });

  it("has theme and sign out actions", () => {
    expect(free.filter((i) => i.action.type === "theme").map((i) => i.label)).toEqual([
      "Theme: Light",
      "Theme: Dark",
      "Theme: System",
    ]);
    expect(free.some((i) => i.action.type === "signout")).toBe(true);
  });

  it("lists every help article linking to its topic", () => {
    const help = free.filter((i) => i.group === "Help");
    const articles = siteConfig.help.topics.flatMap((t) => t.articles.map((a) => ({ q: a.q, id: t.id })));
    expect(help).toHaveLength(articles.length);
    for (const { q, id } of articles) {
      const item = help.find((h) => h.label === q);
      expect(item?.action).toEqual({ type: "navigate", href: `${siteConfig.help.href}#${id}` });
    }
  });

  it("gives every item a unique id", () => {
    const ids = free.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("filterItems", () => {
  it("returns everything for a blank query", () => {
    expect(filterItems(free, "")).toHaveLength(free.length);
    expect(filterItems(free, "   ")).toHaveLength(free.length);
  });

  it("matches case-insensitively on the label", () => {
    expect(labels(filterItems(free, "BILLING"))).toContain("Billing");
    expect(labels(filterItems(free, "sign"))).toContain("Sign out");
  });

  it("matches keywords too", () => {
    expect(labels(filterItems(free, "logout"))).toContain("Sign out");
    expect(labels(filterItems(free, "invoice"))).toContain("Update card or cancel");
  });

  it("requires every typed word to match", () => {
    const result = labels(filterItems(free, "theme dark"));
    expect(result).toEqual(["Theme: Dark"]);
  });

  it("ranks label-start matches ahead of weaker ones", () => {
    const result = labels(filterItems(free, "bill"));
    expect(result[0]).toBe("Billing");
    expect(result).toContain("Update card or cancel");
    expect(result.indexOf("Billing")).toBeLessThan(result.indexOf("Update card or cancel"));
  });

  it("returns nothing when no item matches", () => {
    expect(filterItems(free, "zzzzqqq")).toEqual([]);
  });

  it("finds help articles by topic name", () => {
    expect(labels(filterItems(free, "security"))).toContain("I forgot my password.");
  });

  it("does not mutate the input", () => {
    const copy = [...free];
    filterItems(free, "settings");
    expect(free).toEqual(copy);
  });
});

describe("searchPalette", () => {
  it("groups in display order and caps help articles when the query is blank", () => {
    const sections = searchPalette(free, "");
    expect(sections.map((s) => s.group)).toEqual(["Navigate", "Actions", "Help"]);
    expect(sections[2]?.items).toHaveLength(EMPTY_QUERY_HELP_LIMIT);
  });

  it("shows all matching help articles once the user types", () => {
    const sections = searchPalette(free, "how");
    const help = sections.find((s) => s.group === "Help");
    expect(help?.items.length).toBeGreaterThan(EMPTY_QUERY_HELP_LIMIT);
  });

  it("omits empty groups", () => {
    const sections = searchPalette(free, "pricing");
    expect(sections.every((s) => s.items.length > 0)).toBe(true);
  });

  it("flattens in the same order as displayed", () => {
    const sections = searchPalette(free, "");
    const flat = flattenSections(sections);
    expect(flat).toHaveLength(sections.reduce((n, s) => n + s.items.length, 0));
    expect(flat[0]?.group).toBe("Navigate");
  });
});

describe("spreadsheets in the palette", () => {
  const withSheets = buildPaletteItems("free", siteConfig, [
    { slug: "customers", name: "Customers" },
    { slug: "q3-sales", name: "Q3 sales" },
  ]);

  it("lists each spreadsheet with a link to its page", () => {
    const sheets = withSheets.filter((i) => i.group === "Spreadsheets");
    expect(labels(sheets)).toEqual(["Customers", "Q3 sales"]);
    expect(sheets[1]?.action).toEqual({ type: "navigate", href: "/dashboard/data/q3-sales" });
  });

  it("places them between Navigate and Actions and finds them by name", () => {
    expect(searchPalette(withSheets, "").map((s) => s.group)).toEqual(["Navigate", "Spreadsheets", "Actions", "Help"]);
    const found = searchPalette(withSheets, "q3").flatMap((s) => labels(s.items));
    expect(found).toContain("Q3 sales");
  });

  it("has none when the user has no spreadsheets", () => {
    expect(free.some((i) => i.group === "Spreadsheets")).toBe(false);
  });
});

describe("recent commands", () => {
  it("puts recent commands first for a blank query, without listing them twice", () => {
    const sections = searchPalette(free, "", ["action:billing", "go:pricing"]);
    expect(sections[0]?.group).toBe("Recent");
    expect(labels(sections[0]?.items ?? [])).toEqual(["Update card or cancel", "Pricing"]);
    const flat = flattenSections(sections);
    expect(new Set(flat.map((i) => i.id)).size).toBe(flat.length);
    expect(sections.find((s) => s.group === "Actions")?.items.map((i) => i.id)).not.toContain("action:billing");
    expect(sections[0]?.items[0]?.action).toEqual(free.find((i) => i.id === "action:billing")?.action);
  });

  it("shows no Recent group while searching, and skips unknown or sign-out ids", () => {
    expect(searchPalette(free, "billing", ["action:billing"]).some((s) => s.group === "Recent")).toBe(false);
    const sections = searchPalette(free, "", ["gone", "action:signout"]);
    expect(sections.some((s) => s.group === "Recent")).toBe(false);
  });

  it("remembers the source id of a recent copy, but never sign out", () => {
    const copy = searchPalette(free, "", ["go:pricing"])[0]?.items[0];
    expect(copy && recentIdOf(copy)).toBe("go:pricing");
    expect(recentIdOf(free.find((i) => i.id === "action:signout")!)).toBeNull();
  });

  it("pushRecent moves to the front, dedupes and caps", () => {
    expect(pushRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
    expect(pushRecent(["a", "b", "c"], "d")).toEqual(["d", "a", "b"]);
  });

  it("parseRecent ignores bad data", () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent("nope")).toEqual([]);
    expect(parseRecent('{"a":1}')).toEqual([]);
    expect(parseRecent('["a",1,"b"]')).toEqual(["a", "b"]);
  });
});

describe("moveIndex", () => {
  it("moves and wraps in both directions", () => {
    expect(moveIndex(0, 1, 3)).toBe(1);
    expect(moveIndex(2, 1, 3)).toBe(0);
    expect(moveIndex(0, -1, 3)).toBe(2);
  });

  it("is safe for an empty list", () => {
    expect(moveIndex(0, 1, 0)).toBe(0);
  });
});

describe("paletteShortcut", () => {
  const base = { ctrlKey: false, metaKey: false, altKey: false, inEditableField: false };

  it("toggles on Ctrl+K and Cmd+K, even inside a field", () => {
    expect(paletteShortcut({ ...base, key: "k", ctrlKey: true })).toBe("toggle");
    expect(paletteShortcut({ ...base, key: "K", metaKey: true, inEditableField: true })).toBe("toggle");
  });

  it("opens on / only when not typing", () => {
    expect(paletteShortcut({ ...base, key: "/" })).toBe("open");
    expect(paletteShortcut({ ...base, key: "/", inEditableField: true })).toBeNull();
  });

  it("ignores other keys and modified slashes", () => {
    expect(paletteShortcut({ ...base, key: "k" })).toBeNull();
    expect(paletteShortcut({ ...base, key: "a", ctrlKey: true })).toBeNull();
    expect(paletteShortcut({ ...base, key: "/", ctrlKey: true })).toBeNull();
  });
});
