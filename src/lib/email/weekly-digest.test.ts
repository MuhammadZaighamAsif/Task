import { describe, expect, it } from "vitest";
import { buildWeeklyDigest, digestHeadline, digestSubject, escapeHtml, scoreLabel, settingsUrl, spreadsheetUrl, type DigestDataset } from "./weekly-digest";

const dataset = (over: Partial<DigestDataset> = {}): DigestDataset => ({
  name: "Customers & invoices",
  slug: "customers-and-invoices",
  rowCount: 1200,
  score: 72,
  issueCount: 4,
  capped: false,
  topIssues: [
    { severity: "high", message: "3 rows look like duplicates", rows: 3 },
    { severity: "low", message: "5 cells have extra spaces", rows: 5 },
  ],
  ...over,
});

const base = { appUrl: "https://app.example.com", displayName: "Sana" };

describe("buildWeeklyDigest", () => {
  it("includes score, top issues and a link to the spreadsheet by slug, in both formats", () => {
    const { html, text, subject } = buildWeeklyDigest({ ...base, datasets: [dataset()] });
    expect(subject).toBe("Your weekly data health report: Customers & invoices scores 72/100");
    for (const body of [html, text]) {
      expect(body).toContain("72");
      expect(body).toContain("3 rows look like duplicates");
      expect(body).toContain("https://app.example.com/dashboard/data/customers-and-invoices");
    }
    expect(text).toContain("Hi Sana,");
    expect(text).toContain("[High] 3 rows look like duplicates (3 rows)");
  });

  it("offers a one-click way to turn the emails off", () => {
    const { html, text } = buildWeeklyDigest({ ...base, datasets: [dataset()] });
    expect(html).toContain(`href="https://app.example.com/dashboard/settings#weekly-report"`);
    expect(html).toContain("Turn off these emails");
    expect(text).toContain("https://app.example.com/dashboard/settings#weekly-report");
  });

  it("is accessible plain HTML: language, one h1, headings per spreadsheet, no images", () => {
    const { html } = buildWeeklyDigest({ ...base, datasets: [dataset(), dataset({ name: "Orders", slug: "orders" })] });
    expect(html).toContain('<html lang="en">');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<h2/g)).toHaveLength(2);
    expect(html).not.toContain("<img");
  });

  it("escapes spreadsheet names and messages", () => {
    const { html } = buildWeeklyDigest({
      ...base,
      displayName: "<b>x</b>",
      datasets: [dataset({ name: `<script>alert("x")</script>`, topIssues: [{ severity: "low", message: "a < b & c", rows: 1 }] })],
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("a &lt; b &amp; c");
  });

  it("handles a healthy spreadsheet and a missing display name", () => {
    const healthy = dataset({ score: 100, issueCount: 0, topIssues: [] });
    const { html, text, subject } = buildWeeklyDigest({ appUrl: base.appUrl, displayName: null, datasets: [healthy] });
    expect(subject).toBe("Your weekly data health report: everything looks healthy");
    expect(html).toContain("No issues found.");
    expect(text.startsWith("Hi,")).toBe(true);
  });

  it("says when only the first rows of a large sheet were checked", () => {
    expect(buildWeeklyDigest({ ...base, datasets: [dataset({ capped: true })] }).text).toContain("first 20,000 rows");
  });
});

describe("message and layout", () => {
  it("opens with a plain-language headline and a summary of the week", () => {
    const { html, text } = buildWeeklyDigest({ ...base, datasets: [dataset(), dataset({ name: "Orders", slug: "orders", score: 40, issueCount: 6 })] });
    expect(text).toContain("We found 10 things worth a look across 2 spreadsheets. Orders needs the most attention.");
    expect(html).toContain("issues found");
    expect(html).toContain("56/100");
    expect(html).toContain("nothing in your data was changed");
  });

  it("names the state in words as well as colour, and points at the full report when issues are cut off", () => {
    const { html } = buildWeeklyDigest({ ...base, datasets: [dataset()] });
    expect(html).toContain("72/100 &middot; Needs attention");
    expect(html).toContain("and 2 more issues in the full report.");
    expect(html).toContain("Review Customers &amp; invoices");
  });

  it("starts with a hidden preheader and uses no images", () => {
    const { html } = buildWeeklyDigest({ ...base, datasets: [dataset({ issueCount: 0, topIssues: [] })] });
    expect(html).toContain("No issues found. Nothing was changed in your data.");
    expect(html).not.toContain("<img");
  });
});

describe("helpers", () => {
  it("writes the headline for clean and messy weeks", () => {
    expect(digestHeadline([dataset({ issueCount: 0, topIssues: [] })])).toBe("Good news: your spreadsheet looks clean this week.");
    expect(digestHeadline([dataset({ issueCount: 1 })])).toBe("We found 1 thing worth a look in Customers & invoices.");
  });

  it("summarises several spreadsheets in the subject", () => {
    expect(digestSubject([dataset(), dataset({ issueCount: 1 })])).toBe("Your weekly data health report: 5 issues across 2 spreadsheets");
  });

  it("labels scores", () => {
    expect([scoreLabel(95), scoreLabel(60), scoreLabel(10)]).toEqual(["Healthy", "Needs attention", "Needs cleaning"]);
  });

  it("builds links and escapes", () => {
    expect(spreadsheetUrl("https://a.test", "my sheet")).toBe("https://a.test/dashboard/data/my%20sheet");
    expect(settingsUrl("https://a.test")).toBe("https://a.test/dashboard/settings#weekly-report");
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  });
});
