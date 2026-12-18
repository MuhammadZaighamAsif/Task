import { Download, ExternalLink, FileText } from "lucide-react";
import { StatusBadge } from "@/components/billing/status-badge";
import type { InvoiceView } from "@/lib/billing/view-models";

const LINK_CLASS =
  "inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

/** Invoice history. Server-renderable: receives plain view models. */
export function InvoicesTable({ invoices }: { invoices: InvoiceView[] }) {
  if (invoices.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-6 py-10 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <FileText className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-medium text-foreground">No invoices yet</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Invoices appear here after your first payment, with links to view or download each one.
        </p>
      </div>
    );
  }

  return (
    <div className="relative overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[34rem] border-collapse text-sm">
        <caption className="sr-only">Your most recent invoices</caption>
        <thead>
          <tr className="border-b border-border bg-muted/50 text-left text-xs font-medium text-muted-foreground">
            <th scope="col" className="px-4 py-2.5 font-medium">Date</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Description</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Amount</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">
              <span className="sr-only">Links</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id} className="border-b border-border last:border-b-0">
              <td className="px-4 py-3 whitespace-nowrap text-foreground">
                <time dateTime={invoice.date}>{invoice.dateLabel}</time>
              </td>
              <td className="max-w-[16rem] truncate px-4 py-3 text-muted-foreground" title={invoice.description}>
                {invoice.description}
              </td>
              <td className="px-4 py-3 text-right font-medium text-foreground tabular-nums">{invoice.amountLabel}</td>
              <td className="px-4 py-3">
                <StatusBadge tone={invoice.tone}>{invoice.statusLabel}</StatusBadge>
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-4">
                  {invoice.hostedUrl ? (
                    <a href={invoice.hostedUrl} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                      View <ExternalLink className="size-3.5" aria-hidden />
                      <span className="sr-only">invoice {invoice.number ?? invoice.dateLabel} (opens in a new tab)</span>
                    </a>
                  ) : null}
                  {invoice.pdfUrl ? (
                    <a href={invoice.pdfUrl} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                      PDF <Download className="size-3.5" aria-hidden />
                      <span className="sr-only">for invoice {invoice.number ?? invoice.dateLabel}</span>
                    </a>
                  ) : null}
                  {!invoice.hostedUrl && !invoice.pdfUrl ? <span className="text-muted-foreground">{"—"}</span> : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
