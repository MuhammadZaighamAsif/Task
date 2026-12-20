/**
 * The email sent when an alert trips: short, plain, one number and a link. Table-based HTML with inline styles
 * and no images. Pure (no I/O) so it can be tested. It carries the sheet's name, the alert's name and the one
 * number; no row contents.
 */
import { conditionText, type AlertOp } from "@/lib/data/alerts";
import { escapeHtml, spreadsheetUrl } from "./weekly-digest";

export type AlertEmailInput = {
  appUrl: string;
  datasetName: string;
  datasetSlug: string;
  alertName: string;
  value: number;
  op: AlertOp;
  threshold: number;
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

export function buildAlertEmail(input: AlertEmailInput): { subject: string; html: string; text: string } {
  const value = number.format(input.value);
  const condition = conditionText(input.op, input.threshold);
  const link = spreadsheetUrl(input.appUrl, input.datasetSlug);
  const alertsLink = `${link}`;
  const subject = `Alert: ${input.alertName} ${condition}`.slice(0, 150);

  const text = [
    `${input.alertName} ${condition}.`,
    "",
    `It is ${value} now, in "${input.datasetName}".`,
    `Open the sheet: ${link}`,
    "",
    "You get this because you set an alert on this spreadsheet. You will not be emailed again until it clears and trips again.",
    `Turn it off in the sheet: open it, then More, then Alerts. ${alertsLink}`,
    "",
  ].join("\n");

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f4f5;font-family:${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e4e4e7">
<tr><td style="padding:24px 28px">
<p style="margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#991b1b;font-family:${FONT}">Alert</p>
<h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#18181b;font-family:${FONT}">${escapeHtml(input.alertName)} ${escapeHtml(condition)}</h1>
<p style="margin:0 0 6px;font-size:34px;font-weight:700;line-height:1.1;color:#18181b;font-family:${FONT}">${escapeHtml(value)}</p>
<p style="margin:0 0 20px;font-size:14px;color:#52525b;font-family:${FONT}">now, in ${escapeHtml(input.datasetName)}</p>
<a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#4f46e5;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;font-family:${FONT}">Open the sheet</a>
<p style="margin:22px 0 0;font-size:12px;line-height:1.5;color:#52525b;font-family:${FONT}">You get this because you set an alert on this spreadsheet. You won't be emailed again until it clears and trips again. To turn it off, open the sheet, then More, then Alerts.</p>
</td></tr></table></td></tr></table></body></html>`;

  return { subject, html, text };
}
