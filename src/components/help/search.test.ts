import { describe, expect, it } from "vitest";
import {
  articleMatches,
  countArticles,
  filterTopics,
  resultsSummary,
  searchTerms,
  type HelpTopic,
} from "./search";

const TOPICS: HelpTopic[] = [
  {
    id: "billing",
    title: "Plans and billing",
    articles: [
      { q: "How do I upgrade to Pro?", a: "Go to Pricing and pay securely with Stripe." },
      { q: "Where are my invoices?", a: "All invoices are listed on the Billing page." },
    ],
  },
  {
    id: "account",
    title: "Account and security",
    articles: [{ q: "I forgot my password.", a: "Click Forgot password and we will email a reset link." }],
  },
];

describe("searchTerms", () => {
  it("lower-cases and splits on whitespace", () => {
    expect(searchTerms("  Reset   LINK ")).toEqual(["reset", "link"]);
  });
  it("returns no terms for a blank query", () => {
    expect(searchTerms("   ")).toEqual([]);
  });
});

describe("articleMatches", () => {
  const article = { q: "How do I cancel?", a: "Open Billing and click Manage." };
  it("matches the question and the answer, case-insensitively", () => {
    expect(articleMatches(article, ["CANCEL".toLowerCase()])).toBe(true);
    expect(articleMatches(article, ["manage"])).toBe(true);
  });
  it("requires every term", () => {
    expect(articleMatches(article, ["cancel", "billing"])).toBe(true);
    expect(articleMatches(article, ["cancel", "stripe"])).toBe(false);
  });
});

describe("filterTopics", () => {
  it("returns everything for a blank query", () => {
    expect(filterTopics(TOPICS, "  ")).toEqual(TOPICS);
  });
  it("filters by question text", () => {
    const result = filterTopics(TOPICS, "invoices");
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe("billing");
    expect(result[0]?.articles.map((a) => a.q)).toEqual(["Where are my invoices?"]);
  });
  it("filters by answer text, ignoring case", () => {
    const result = filterTopics(TOPICS, "STRIPE");
    expect(countArticles(result)).toBe(1);
  });
  it("drops topics with no match", () => {
    expect(filterTopics(TOPICS, "password").map((t) => t.id)).toEqual(["account"]);
  });
  it("returns an empty list when nothing matches", () => {
    expect(filterTopics(TOPICS, "zzzz")).toEqual([]);
  });
  it("does not mutate the input", () => {
    filterTopics(TOPICS, "invoices");
    expect(countArticles(TOPICS)).toBe(3);
  });
});

describe("resultsSummary", () => {
  it("describes all articles when there is no query", () => {
    expect(resultsSummary(12, "")).toBe("12 articles");
    expect(resultsSummary(1, " ")).toBe("1 article");
  });
  it("describes matches and misses", () => {
    expect(resultsSummary(3, "billing")).toBe('3 articles match "billing"');
    expect(resultsSummary(1, "billing")).toBe('1 article matches "billing"');
    expect(resultsSummary(0, "zzz")).toBe('No articles match "zzz"');
  });
});
