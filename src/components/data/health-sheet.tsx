"use client";

import { useState } from "react";
import { Check, Eye, Loader2, Lock, Sparkles, Stethoscope, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { HealthIssue, HealthReport } from "@/lib/data/types";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { FixAllDialog } from "./fix-all-dialog";
import { collectFixes, fixAllLabel } from "./fix-all-model";
import { pluralize, relativeTime } from "./format";
import { clampScore, groupIssues, scoreHeadline, scoreTone, SEVERITY_LABELS } from "./health-model";

type Props = {
  plan: Plan;
  datasetId: string;
  /** Free users tapped "Fix all": open the upgrade prompt. */
  onUpgrade: () => void;
  /** "Fix all" handled these issues: mark them fixed and refresh the data. */
  onFixedMany: (issueIds: string[]) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report: HealthReport | null;
  running: boolean;
  error: string | null;
  /** The data changed after this report was made. */
  stale: boolean;
  fixedIds: ReadonlySet<string>;
  /** Issue id currently being previewed. */
  busyIssueId: string | null;
  onRun: () => void;
  onShowRows: (issue: HealthIssue) => void;
  onFix: (issue: HealthIssue) => void;
};

export function HealthSheet({
  plan,
  datasetId,
  onUpgrade,
  onFixedMany,
  open,
  onOpenChange,
  report,
  running,
  error,
  stale,
  fixedIds,
  busyIssueId,
  onRun,
  onShowRows,
  onFix,
}: Props) {
  const [fixAllOpen, setFixAllOpen] = useState(false);
  const groups = report ? groupIssues(report.issues) : [];
  const remaining = report ? report.issues.filter((i) => !fixedIds.has(i.id)).length : 0;
  const fixes = collectFixes(report, fixedIds);
  const isPro = plan === "pro";
  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full gap-0 sm:max-w-lg">
          <SheetHeader className="border-b border-border pr-12">
            <SheetTitle>Data health check</SheetTitle>
            <SheetDescription>Looks for duplicates, missing values and odd formats. Fixes are previewed before anything changes.</SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {error ? (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            {!report ? (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-10 text-center">
                <span className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary">
                  <Stethoscope aria-hidden="true" className="size-5" />
                </span>
                <p className="text-sm font-medium text-foreground">Check this spreadsheet for problems</p>
                <p className="max-w-xs text-sm text-muted-foreground">It takes a few seconds and doesn&apos;t change your data.</p>
                <Button onClick={onRun} disabled={running} className="h-11 gap-2 sm:h-9">
                  {running ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Stethoscope aria-hidden="true" />}
                  {running ? "Checking…" : "Run health check"}
                </Button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-4">
                  <ScoreRing score={report.score} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-base font-semibold text-foreground">{scoreHeadline(report.score, remaining)}</p>
                    <p className="text-sm text-muted-foreground">
                      {report.issues.length === 0
                        ? `Checked ${pluralize(report.rowCount, "row")} and found nothing to fix.`
                        : `${pluralize(remaining, "issue")} left to look at · checked ${relativeTime(report.checkedAt)}`}
                    </p>
                  </div>
                  <Button variant="outline" onClick={onRun} disabled={running} className="h-11 shrink-0 sm:h-8">
                    {running ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                    {running ? "Checking…" : "Run again"}
                  </Button>
                </div>
                {stale ? (
                  <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground" role="status">
                    Your data has changed since this check. Run it again for fresh results.
                  </p>
                ) : null}

                {fixes.items.length >= 2 ? (
                  <div className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-foreground">Clean it all up in one go</p>
                      <p className="text-xs text-muted-foreground">
                        {isPro
                          ? "Review every fix together, confirm once, and undo from History."
                          : "Apply every fix after one review. Included with Pro."}
                      </p>
                    </div>
                    <Button
                      onClick={() => (isPro ? setFixAllOpen(true) : onUpgrade())}
                      disabled={busyIssueId !== null}
                      className="h-11 shrink-0 gap-1.5 sm:h-9"
                    >
                      {isPro ? <Sparkles aria-hidden="true" /> : <Lock aria-hidden="true" />}
                      {fixAllLabel(fixes)}
                      {isPro ? null : (
                        <Badge variant="secondary" className="ml-0.5">
                          Pro
                        </Badge>
                      )}
                    </Button>
                  </div>
                ) : null}

                {groups.map((group) => (
                  <section key={group.kind} aria-label={group.label} className="space-y-2">
                    <h3 className="text-sm font-semibold text-foreground">{group.label}</h3>
                    <ul className="flex flex-col gap-2">
                      {group.issues.map((issue) => (
                        <IssueCard
                          key={issue.id}
                          issue={issue}
                          fixed={fixedIds.has(issue.id)}
                          busy={busyIssueId === issue.id}
                          disabled={busyIssueId !== null}
                          onShowRows={() => onShowRows(issue)}
                          onFix={() => onFix(issue)}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
      <FixAllDialog
        open={fixAllOpen}
        onOpenChange={setFixAllOpen}
        datasetId={datasetId}
        set={fixes}
        onUpgrade={onUpgrade}
        onApplied={onFixedMany}
      />
    </>
  );
}

function IssueCard({
  issue,
  fixed,
  busy,
  disabled,
  onShowRows,
  onFix,
}: {
  issue: HealthIssue;
  fixed: boolean;
  busy: boolean;
  disabled: boolean;
  onShowRows: () => void;
  onFix: () => void;
}) {
  return (
    <li className={cn("rounded-lg border border-border p-3", fixed && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={issue.severity === "high" ? "destructive" : issue.severity === "medium" ? "default" : "secondary"}>
          {SEVERITY_LABELS[issue.severity]}
        </Badge>
        <span className="text-xs text-muted-foreground tabular-nums">{pluralize(issue.rowIds.length, "row")} affected</span>
        {fixed ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary">
            <Check aria-hidden="true" className="size-3.5" />
            Fixed
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-foreground">{issue.message}</p>
      {!fixed ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {issue.rowIds.length > 0 ? (
            <Button variant="outline" size="sm" onClick={onShowRows} disabled={disabled} className="h-11 gap-1.5 sm:h-8">
              <Eye aria-hidden="true" />
              Show rows
            </Button>
          ) : null}
          {issue.fix ? (
            <Button size="sm" onClick={onFix} disabled={disabled} className="h-11 gap-1.5 sm:h-8">
              {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Wrench aria-hidden="true" />}
              {issue.fixLabel ?? "Fix"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function ScoreRing({ score }: { score: number }) {
  const value = clampScore(score);
  const tone = scoreTone(value);
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      role="img"
      aria-label={`Health score ${value} out of 100`}
      className={cn(
        "relative grid size-16 shrink-0 place-items-center",
        tone === "good" ? "text-primary" : tone === "fair" ? "text-foreground" : "text-destructive",
      )}
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={radius} fill="none" strokeWidth="6" className="stroke-muted" />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
        />
      </svg>
      <span className="text-lg font-semibold tabular-nums">{value}</span>
    </div>
  );
}
