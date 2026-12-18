import type { HealthIssue, HealthIssueKind } from "@/lib/data/types";

export const ISSUE_GROUP_LABELS: Record<HealthIssueKind, string> = {
  duplicate: "Duplicates",
  missing: "Missing values",
  format: "Format problems",
  outlier: "Unusual values",
  whitespace: "Extra spaces",
};

const GROUP_ORDER: readonly HealthIssueKind[] = ["duplicate", "missing", "format", "whitespace", "outlier"];
const SEVERITY_RANK: Record<HealthIssue["severity"], number> = { high: 0, medium: 1, low: 2 };

export const SEVERITY_LABELS: Record<HealthIssue["severity"], string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export type IssueGroup = { kind: HealthIssueKind; label: string; issues: HealthIssue[] };

/** Issues grouped by kind (duplicates first), most severe and widest first inside a group. */
export function groupIssues(issues: readonly HealthIssue[]): IssueGroup[] {
  return GROUP_ORDER.map((kind) => ({
    kind,
    label: ISSUE_GROUP_LABELS[kind],
    issues: issues
      .filter((issue) => issue.kind === kind)
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.rowIds.length - a.rowIds.length),
  })).filter((group) => group.issues.length > 0);
}

export type ScoreTone = "good" | "fair" | "poor";

export function scoreTone(score: number): ScoreTone {
  if (score >= 80) return "good";
  if (score >= 50) return "fair";
  return "poor";
}

export function scoreHeadline(score: number, issueCount: number): string {
  if (issueCount === 0) return "Your data looks healthy";
  const tone = scoreTone(score);
  if (tone === "good") return "Mostly healthy, with a few things to tidy";
  if (tone === "fair") return "A few problems worth fixing";
  return "This data needs some cleaning";
}

export function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}
