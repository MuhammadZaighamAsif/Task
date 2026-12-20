/**
 * The weekly data health report email: an accessible HTML and text digest. The HTML is table-based
 * with inline styles (the only layout every mail client renders) and carries no images.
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

const BRAND = "#4f46e5";

/** Colours pair a tinted background with a dark text colour (4.5:1 or better), and the label always names the state. */
const SCORE_TONE: Record<"good" | "warn" | "bad", { fg: string; bg: string; bar: string }> = {
  good: { fg: "#166534", bg: "#dcfce7", bar: "#16a34a" },
  warn: { fg: "#92400e", bg: "#fef3c7", bar: "#d97706" },
  bad: { fg: "#991b1b", bg: "#fee2e2", bar: "#dc2626" },
};

function scoreTone(score: number) {
  return SCORE_TONE[score >= 80 ? "good" : score >= 50 ? "warn" : "bad"];
}

const SEVERITY_TONE: Record<DigestIssue["severity"], { fg: string; bg: string }> = {
  high: { fg: "#991b1b", bg: "#fee2e2" },
  medium: { fg: "#92400e", bg: "#fef3c7" },
  low: { fg: "#3f3f46", bg: "#f4f4f5" },
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** One line under the greeting that says what the week looks like, so the reader knows whether to act. */
export function digestHeadline(datasets: readonly DigestDataset[]): string {
  const issues = datasets.reduce((sum, d) => sum + d.issueCount, 0);
  if (datasets.length === 0) return "Here is how your spreadsheets look this week.";
  if (issues === 0) return datasets.length === 1 ? "Good news: your spreadsheet looks clean this week." : "Good news: all your spreadsheets look clean this week.";
  const worst = datasets.reduce((a, b) => (b.score < a.score ? b : a));
  return datasets.length === 1
    ? `We found ${plural(issues, "thing")} worth a look in ${worst.name}.`
    : `We found ${plural(issues, "thing")} worth a look across ${plural(datasets.length, "spreadsheet")}. ${worst.name} needs the most attention.`;
}

function preheader(datasets: readonly DigestDataset[]): string {
  const issues = datasets.reduce((sum, d) => sum + d.issueCount, 0);
  return issues === 0 ? "No issues found. Nothing was changed in your data." : `${plural(issues, "issue")} found. Nothing was changed in your data.`;
}

export function buildWeeklyDigest(input: DigestInput): Digest {
  const { appUrl, displayName, datasets } = input;
  const greeting = displayName?.trim() ? `Hi ${displayName.trim()},` : "Hi,";
  const headline = digestHeadline(datasets);
  const intro = "This is a read-only check, so nothing in your data was changed.";
  const settings = settingsUrl(appUrl);
  const stopLine = "You get this because you turned on the weekly report. Turn it off any time in Settings:";
  const subject = digestSubject(datasets);
  const totalIssues = datasets.reduce((sum, d) => sum + d.issueCount, 0);

  const textBlocks = datasets.map((d) => {
    const lines = [
      `${d.name}: ${d.score}/100 (${scoreLabel(d.score)})`,
      `${plural(d.rowCount, "row")}, ${d.issueCount === 0 ? "no issues found" : plural(d.issueCount, "issue") + " found"}${d.capped ? " (checked the first 20,000 rows)" : ""}`,
      ...d.topIssues.map((i) => `  - [${SEVERITY_LABEL[i.severity]}] ${i.message} (${plural(i.rows, "row")})`),
      `Review it: ${spreadsheetUrl(appUrl, d.slug)}`,
    ];
    return lines.join("\n");
  });
  const text = [greeting, "", headline, intro, "", ...textBlocks.flatMap((b) => [b, ""]), stopLine, settings, ""].join("\n");

  const summaryCell = (value: string, label: string) =>
    `<td align="center" style="padding:12px 8px;font-family:${FONT}"><div style="font-size:22px;font-weight:700;color:#18181b;line-height:1.2">${escapeHtml(value)}</div><div style="font-size:12px;color:#52525b;line-height:1.4">${escapeHtml(label)}</div></td>`;
  const averageScore = datasets.length > 0 ? Math.round(datasets.reduce((sum, d) => sum + d.score, 0) / datasets.length) : 0;
  const summary = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;background:#f4f4f5;border-radius:10px"><tr>${summaryCell(String(datasets.length), datasets.length === 1 ? "spreadsheet" : "spreadsheets")}${summaryCell(totalIssues.toLocaleString("en-US"), totalIssues === 1 ? "issue found" : "issues found")}${summaryCell(`${averageScore}/100`, "average score")}</tr></table>`;

  const htmlBlocks = datasets.map((d) => {
    const tone = scoreTone(d.score);
    const width = Math.max(2, Math.min(100, Math.round(d.score)));
    const issues =
      d.topIssues.length > 0
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0">${d.topIssues
            .map((i) => {
              const sev = SEVERITY_TONE[i.severity];
              return `<tr><td valign="top" width="72" style="padding:5px 10px 5px 0"><span style="display:inline-block;padding:2px 8px;border-radius:999px;background:${sev.bg};color:${sev.fg};font-size:12px;font-weight:700;font-family:${FONT}">${SEVERITY_LABEL[i.severity]}</span></td><td style="padding:5px 0;font-size:14px;color:#27272a;font-family:${FONT}">${escapeHtml(i.message)} <span style="color:#52525b">(${plural(i.rows, "row")})</span></td></tr>`;
            })
            .join("")}</table>`
        : `<p style="margin:14px 0 0;font-size:14px;color:#166534;font-family:${FONT}">No issues found. Nice and tidy.</p>`;
    const more = d.issueCount > d.topIssues.length ? `<p style="margin:6px 0 0;font-size:13px;color:#52525b;font-family:${FONT}">and ${plural(d.issueCount - d.topIssues.length, "more issue")} in the full report.</p>` : "";
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;border:1px solid #e4e4e7;border-radius:10px"><tr><td style="padding:18px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="top"><h2 style="margin:0;font-size:17px;line-height:1.3;color:#18181b;font-family:${FONT}">${escapeHtml(d.name)}</h2><p style="margin:2px 0 0;font-size:13px;color:#52525b;font-family:${FONT}">${plural(d.rowCount, "row")}${d.issueCount > 0 ? `, ${plural(d.issueCount, "issue")} found` : ""}${d.capped ? " (checked the first 20,000 rows)" : ""}</p></td>
<td valign="top" align="right" style="white-space:nowrap"><span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${tone.bg};color:${tone.fg};font-size:13px;font-weight:700;font-family:${FONT}">${d.score}/100 &middot; ${scoreLabel(d.score)}</span></td>
</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 0"><tr><td style="background:#e4e4e7;border-radius:999px;height:6px;font-size:0;line-height:0"><table role="presentation" width="${width}%" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${tone.bar};border-radius:999px;height:6px;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr></table>
${issues}${more}
<p style="margin:16px 0 0"><a href="${escapeHtml(spreadsheetUrl(appUrl, d.slug))}" style="display:inline-block;padding:9px 16px;border-radius:8px;background:${BRAND};color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;font-family:${FONT}">Review ${escapeHtml(d.name)}</a></p>
</td></tr></table>`;
  });

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5;color:#18181b;font-family:${FONT};font-size:16px;line-height:1.5">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader(datasets))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f5"><tr><td align="center" style="padding:24px 12px">
<main style="display:block;max-width:560px;margin:0 auto;text-align:left">
<p style="margin:0 0 16px;font-size:18px;font-weight:700;color:${BRAND};font-family:${FONT}">SheetPilot</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border-radius:14px"><tr><td style="padding:28px 24px">
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#18181b;font-family:${FONT}">Your weekly data health report</h1>
<p style="margin:0 0 4px;font-family:${FONT}">${escapeHtml(greeting)}</p>
<p style="margin:0 0 4px;font-family:${FONT}">${escapeHtml(headline)}</p>
<p style="margin:0 0 20px;font-size:14px;color:#52525b;font-family:${FONT}">${escapeHtml(intro)}</p>
${summary}
${htmlBlocks.join("\n")}
</td></tr></table>
<p style="margin:16px 8px 0;font-size:13px;line-height:1.5;color:#52525b;font-family:${FONT}">You get this because you turned on the weekly report. <a href="${escapeHtml(settings)}" style="color:${BRAND}">Turn off these emails</a> in Settings any time.</p>
</main>
</td></tr></table>
</body>
</html>`;

  return { subject, html, text };
}
