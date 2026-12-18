import Link from "next/link";
import { ArrowRight, CheckCircle2, Info } from "lucide-react";
import { clampScore, scoreHeadline, scoreTone } from "@/components/data/health-model";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import type { PublicCategory, PublicHealthResult, PublicIssue } from "@/lib/public-health/summary";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, word: string) => `${fmt(n)} ${word}${n === 1 ? "" : "s"}`;

const SEVERITY_LABEL: Record<PublicIssue["severity"], string> = { high: "High priority", medium: "Medium", low: "Minor" };

function ScoreRing({ score }: { score: number }) {
  const value = clampScore(score);
  const tone = scoreTone(value);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      role="img"
      aria-label={`Health score ${value} out of 100`}
      className={cn(
        "relative grid size-28 shrink-0 place-items-center",
        tone === "good" ? "text-primary" : tone === "fair" ? "text-foreground" : "text-destructive",
      )}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="8" className="stroke-muted" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700"
        />
      </svg>
      <span className="flex flex-col items-center leading-none">
        <span className="text-3xl font-semibold tabular-nums">{value}</span>
        <span className="mt-1 text-xs text-muted-foreground">out of 100</span>
      </span>
    </div>
  );
}

function IssueRow({ issue }: { issue: PublicIssue }) {
  return (
    <li className="rounded-lg border border-border bg-background p-3">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-sm font-medium text-foreground">{issue.title}</p>
        <span className="shrink-0 text-xs text-muted-foreground">
          {SEVERITY_LABEL[issue.severity]} · {plural(issue.rowCount, "row")}
        </span>
      </div>
      {issue.examples.length > 0 ? (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>For example</span>
          {issue.examples.map((example) => (
            <code key={example} className="max-w-full truncate rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
              {example}
            </code>
          ))}
        </p>
      ) : null}
      {issue.rowNumbers.length > 0 ? (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {issue.rowCount > issue.rowNumbers.length ? "Includes " : "In "}
          {issue.rowNumbers.length === 1 ? "row" : "rows"} {issue.rowNumbers.join(", ")}
          {issue.rowCount > issue.rowNumbers.length ? ", and more" : ""}
        </p>
      ) : null}
    </li>
  );
}

function CategoryCard({ category }: { category: PublicCategory }) {
  return (
    <section aria-labelledby={`cat-${category.kind}`} className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={`cat-${category.kind}`} className="text-base font-semibold text-foreground">
          {category.label}
        </h3>
        <p className="text-sm text-muted-foreground">
          {plural(category.issueCount, "issue")} · {plural(category.rowCount, "row")} affected
        </p>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {category.issues.map((issue, i) => (
          <IssueRow key={`${issue.title}-${i}`} issue={issue} />
        ))}
      </ul>
      {category.moreIssues > 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          And {plural(category.moreIssues, "more issue")} of this kind in your sheet.
        </p>
      ) : null}
    </section>
  );
}

export function HealthResults({ result, onReset }: { result: PublicHealthResult; onReset: () => void }) {
  const clean = result.issueCount === 0;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-5 rounded-2xl border border-border bg-card p-5 text-center sm:flex-row sm:p-6 sm:text-left">
        <ScoreRing score={result.score} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {scoreHeadline(result.score, result.issueCount)}
          </h2>
          <p className="text-sm text-muted-foreground">
            {clean
              ? `We checked ${plural(result.rowsChecked, "row")} across ${plural(result.columnCount, "column")} and found nothing to fix.`
              : `We found ${plural(result.issueCount, "issue")} while checking ${plural(result.rowsChecked, "row")} across ${plural(result.columnCount, "column")}.`}
          </p>
        </div>
      </div>

      {result.truncated ? (
        <p role="status" className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            {result.rowsInFile !== null
              ? `Your file has ${fmt(result.rowsInFile)} rows. The free check reads the first ${fmt(result.maxRows)}, so those are the ones analysed here.`
              : `Your file has more rows than the free check reads. We analysed the first ${fmt(result.maxRows)}.`}
          </span>
        </p>
      ) : null}

      {clean ? (
        <p className="flex items-center gap-2 rounded-xl border border-border bg-card p-4 text-sm text-foreground">
          <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-primary" />
          No duplicates, missing values, odd formats or stray spaces turned up in the part we checked.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {result.categories.map((category) => (
            <CategoryCard key={category.kind} category={category} />
          ))}
          <p className="text-xs text-muted-foreground">
            Examples are shortened and personal details such as emails and phone numbers are partly hidden.
          </p>
        </div>
      )}

      <section aria-labelledby="cta-title" className="rounded-2xl bg-foreground px-5 py-8 text-center text-background sm:px-10">
        <h2 id="cta-title" className="mx-auto max-w-xl text-xl font-semibold tracking-tight text-balance sm:text-2xl">
          Create a free account to fix these in one click and ask questions about your data
        </h2>
        <p className="mx-auto mt-2 max-w-prose text-sm text-pretty text-background/80">
          {result.fixableCount > 0
            ? `${result.fixableCount === 1 ? "One of these issues" : `${fmt(result.fixableCount)} of these issues`} can be fixed with a single, previewed click, and every change can be undone.`
            : `Every change in ${siteConfig.name} is previewed first and can be undone.`}{" "}
          No credit card needed.
        </p>
        <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/signup"
            className={cn(
              buttonVariants({ size: "lg" }),
              "h-11 w-full bg-background px-4 text-base text-foreground hover:bg-background/90 sm:w-auto sm:text-sm",
            )}
          >
            Create a free account
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          <button
            type="button"
            onClick={onReset}
            className="h-11 w-full rounded-lg px-4 text-base text-background underline underline-offset-4 outline-none hover:bg-background/10 focus-visible:ring-3 focus-visible:ring-background/60 sm:w-auto sm:text-sm"
          >
            Check another file
          </button>
        </div>
      </section>
    </div>
  );
}
