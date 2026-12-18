/**
 * The weekly data health report email: a plain, accessible HTML and text digest.
 * Pure (no I/O) so it can be tested. Only the owner's own spreadsheet names and
 * the health check's plain-language messages go in; no row contents.
 */

export type DigestIssue = { severity: "high" | "medium" | "low"; message: string; rows: number };

export type DigestDataset = {
  name: string;
  slug: string;
  rowCount: number;
  /** 0 to 100, higher is healthier. */
  score: number;
  /** Total issues found (the list below is only the top few). */
  issueCount: number;
  topIssues: DigestIssue[];
  /** True when the check only looked at the first rows of a very large sheet. */
  capped: boolean;
};

export type DigestInput = {
  /** Site origin without a trailing slash. */
  appUrl: string;
  displayName: string | null;
  datasets: DigestDataset[];
};

export type Digest = { subject: string; html: string; text: string };

const SEVERITY_LABEL: Record<DigestIssue["severity"], string> = { high: "High", medium: "Medium", low: "Low" };

export function scoreLabel(score: number): string {
  if (score >= 80) return "Healthy";
  if (score >= 50) return "Needs attention";
  return "Needs cleaning";
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function spreadsheetUrl(appUrl: string, slug: string): string {
  return `${appUrl}/dashboard/data/${encodeURIComponent(slug)}`;
}

/** Where the opt-out lives. One tap on the link lands on the switch. */
export function settingsUrl(appUrl: string): string {
  return `${appUrl}/dashboard/settings#weekly-report`;
}

function plural(n: number, word: string): string {
  return `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
}

export function digestSubject(datasets: readonly DigestDataset[]): string {
  if (datasets.length === 0) return "Your weekly data health report";
  const worst = datasets.reduce((a, b) => (b.score < a.score ? b : a));
  const issues = datasets.reduce((sum, d) => sum + d.issueCount, 0);
  if (issues === 0) return "Your weekly data health report: everything looks healthy";
  return datasets.length === 1
    ? `Your weekly data health report: ${worst.name} scores ${worst.score}/100`
    : `Your weekly data health report: ${plural(issues, "issue")} across ${plural(datasets.length, "spreadsheet")}`;
}

export function buildWeeklyDigest(input: DigestInput): Digest {
  const { appUrl, displayName, datasets } = input;
  const greeting = displayName?.trim() ? `Hi ${displayName.trim()},` : "Hi,";
  const intro = "Here is how your spreadsheets look this week. Nothing was changed: this is a read-only check.";
  const settings = settingsUrl(appUrl);
  const stopLine = "You get this because you turned on the weekly report. Turn it off any time in Settings:";

  const textBlocks = datasets.map((d) => {
    const lines = [
      `${d.name}: ${d.score}/100 (${scoreLabel(d.score)})`,
      `${plural(d.rowCount, "row")}, ${d.issueCount === 0 ? "no issues found" : plural(d.issueCount, "issue") + " found"}${d.capped ? " (checked the first 20,000 rows)" : ""}`,
      ...d.topIssues.map((i) => `  - [${SEVERITY_LABEL[i.severity]}] ${i.message} (${plural(i.rows, "row")})`),
      `Open it: ${spreadsheetUrl(appUrl, d.slug)}`,
    ];
    return lines.join("\n");
  });
  const text = [greeting, "", intro, "", ...textBlocks.flatMap((b) => [b, ""]), stopLine, settings, ""].join("\n");

  const htmlBlocks = datasets.map((d) => {
    const issues =
      d.topIssues.length > 0
        ? `<ul style="margin:8px 0 0;padding-left:20px">${d.topIssues
            .map(
              (i) =>
                `<li style="margin:4px 0"><strong>${SEVERITY_LABEL[i.severity]}:</strong> ${escapeHtml(i.message)} (${plural(i.rows, "row")})</li>`,
            )
            .join("")}</ul>`
        : `<p style="margin:8px 0 0">No issues found.</p>`;
    return `<section style="margin:0 0 24px;padding:16px;border:1px solid #d4d4d8;border-radius:8px">
<h2 style="margin:0 0 4px;font-size:18px">${escapeHtml(d.name)}</h2>
<p style="margin:0;font-size:16px"><strong>Score ${d.score} out of 100</strong> &ndash; ${scoreLabel(d.score)}</p>
<p style="margin:4px 0 0;color:#3f3f46">${plural(d.rowCount, "row")}${d.issueCount > 0 ? `, ${plural(d.issueCount, "issue")} found` : ""}${d.capped ? " (checked the first 20,000 rows)" : ""}</p>
${issues}
<p style="margin:12px 0 0"><a href="${escapeHtml(spreadsheetUrl(appUrl, d.slug))}" style="color:#1d4ed8">Open ${escapeHtml(d.name)}</a></p>
</section>`;
  });

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(digestSubject(datasets))}</title></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#18181b;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5">
<main style="max-width:560px;margin:0 auto">
<h1 style="margin:0 0 16px;font-size:22px">Your weekly data health report</h1>
<p style="margin:0 0 8px">${escapeHtml(greeting)}</p>
<p style="margin:0 0 24px">${escapeHtml(intro)}</p>
${htmlBlocks.join("\n")}
<p style="margin:24px 0 0;font-size:14px;color:#3f3f46">You get this because you turned on the weekly report. <a href="${escapeHtml(settings)}" style="color:#1d4ed8">Turn off these emails</a> in Settings any time.</p>
</main>
</body>
</html>`;

  return { subject: digestSubject(datasets), html, text };
}
