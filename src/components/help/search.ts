export type HelpArticle = { readonly q: string; readonly a: string };

export type HelpTopic = {
  readonly id: string;
  readonly title: string;
  readonly articles: readonly HelpArticle[];
};

/** Lower-cased, whitespace-separated search terms. Empty for a blank query. */
export function searchTerms(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** True when every term appears in the question or the answer (case-insensitive). */
export function articleMatches(article: HelpArticle, terms: readonly string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = `${article.q}\n${article.a}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

/**
 * Topics reduced to the articles matching `query`. Topics left without any
 * article are dropped. A blank query returns every topic unchanged.
 */
export function filterTopics<T extends HelpTopic>(topics: readonly T[], query: string): HelpTopic[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return [...topics];
  const result: HelpTopic[] = [];
  for (const topic of topics) {
    const articles = topic.articles.filter((article) => articleMatches(article, terms));
    if (articles.length > 0) result.push({ id: topic.id, title: topic.title, articles });
  }
  return result;
}

export function countArticles(topics: readonly HelpTopic[]): number {
  return topics.reduce((total, topic) => total + topic.articles.length, 0);
}

/** Screen-reader friendly summary of the current result count. */
export function resultsSummary(count: number, query: string): string {
  const trimmed = query.trim();
  const noun = count === 1 ? "article" : "articles";
  if (!trimmed) return `${count} ${noun}`;
  if (count === 0) return `No articles match "${trimmed}"`;
  return `${count} ${noun} ${count === 1 ? "matches" : "match"} "${trimmed}"`;
}
