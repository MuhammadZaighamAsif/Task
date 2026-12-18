"use client";

import { useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown, LifeBuoy, Mail, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { countArticles, filterTopics, resultsSummary, type HelpArticle } from "@/components/help/search";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const getHash = () => window.location.hash.slice(1);
const getServerHash = () => "";

function Article({ article, open }: { article: HelpArticle; open: boolean }) {
  return (
    <details open={open} className="group px-4 sm:px-5 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-3 text-left text-base font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span>{article.q}</span>
        <ChevronDown
          className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <p className="max-w-prose pb-5 text-base leading-relaxed text-muted-foreground">{article.a}</p>
    </details>
  );
}

/** Live-filtered help articles grouped by topic. Deep links (`#billing`) open that topic. */
export function HelpCenter() {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const hash = useSyncExternalStore(subscribeToHash, getHash, getServerHash);

  const allTopics = siteConfig.help.topics;
  const topics = useMemo(() => filterTopics(allTopics, query), [allTopics, query]);
  const total = countArticles(topics);
  const searching = query.trim().length > 0;
  const summary = resultsSummary(total, query);

  function clear() {
    setQuery("");
    inputRef.current?.focus();
  }

  return (
    <div>
      <div role="search" className="mx-auto max-w-2xl">
        <label htmlFor={searchId} className="sr-only">
          Search help articles
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                setQuery("");
              }
            }}
            placeholder="Search for answers, e.g. “invoice” or “password”"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            className="h-14 rounded-xl pr-14 pl-12 text-base shadow-xs md:text-base [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear search"
              className="absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <p role="status" aria-live="polite" className="mt-3 min-h-6 text-center text-base text-muted-foreground">
          {summary}
        </p>
      </div>

      {total > 0 ? (
        <nav aria-label="Help topics" className="mt-6">
          <ul className="flex flex-wrap justify-center gap-2">
            {topics.map((topic) => (
              <li key={topic.id}>
                <a
                  href={`#${topic.id}`}
                  className="inline-flex min-h-11 items-center rounded-full border border-border bg-background px-4 text-base font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {topic.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {total === 0 ? (
        <div className="mx-auto mt-8 max-w-xl rounded-xl border border-border bg-card p-6 text-center sm:p-8">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-muted text-foreground">
            <LifeBuoy className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-xl font-semibold text-foreground">No results</h2>
          <p className="mx-auto mt-2 max-w-prose text-base text-muted-foreground">
            We couldn&apos;t find an answer for &ldquo;{query.trim()}&rdquo;. Try a different word, or ask us directly
            and a person will reply within one business day.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button type="button" onClick={clear} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4 text-base")}>
              Clear search
            </button>
            <a href={`mailto:${siteConfig.supportEmail}`} className={cn(buttonVariants(), "h-11 px-4 text-base")}>
              <Mail aria-hidden="true" />
              Contact support
            </a>
          </div>
        </div>
      ) : (
        <div className="mx-auto mt-10 max-w-3xl space-y-10">
          {topics.map((topic) => {
            const active = hash === topic.id;
            const open = active || searching;
            return (
              <section key={topic.id} id={topic.id} aria-labelledby={`${topic.id}-heading`} className="scroll-mt-24">
                <h2 id={`${topic.id}-heading`} className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  {topic.title}
                </h2>
                <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-card">
                  {topic.articles.map((article) => (
                    <Article key={`${article.q}-${open}`} article={article} open={open} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
