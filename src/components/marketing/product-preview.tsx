import { Check, FileSpreadsheet, Sparkles, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Status = "Paid" | "Unpaid" | "Overdue";

type Invoice = {
  customer: string;
  /** Whole cents, so the total below is exact. */
  cents: number;
  due: string;
  status: Status;
  /** Rows the assistant proposes to mark Overdue (unpaid and due before Nov 1). */
  changing?: boolean;
};

const INVOICES: readonly Invoice[] = [
  { customer: "Hanif Traders", cents: 124_000, due: "Oct 02", status: "Unpaid", changing: true },
  { customer: "Greenleaf Cafe", cents: 38_650, due: "Nov 21", status: "Paid" },
  { customer: "Northside Dental", cents: 215_000, due: "Oct 14", status: "Unpaid", changing: true },
  { customer: "Blue Door Studio", cents: 72_000, due: "Sep 20", status: "Overdue" },
  { customer: "Marlow & Sons", cents: 94_525, due: "Oct 28", status: "Unpaid", changing: true },
  { customer: "Sunrise Bakery", cents: 11_800, due: "Dec 05", status: "Unpaid" },
  { customer: "Oak Street Gym", cents: 56_000, due: "Nov 28", status: "Paid" },
];

const CHANGES = INVOICES.filter((row) => row.changing);
const UNPAID = INVOICES.filter((row) => row.status === "Unpaid");
// The "exact number" in the demo is computed from the rows shown, like the real product does.
const UNPAID_TOTAL_CENTS = UNPAID.reduce((sum, row) => sum + row.cents, 0);

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (cents: number) => usd.format(cents / 100);

const STATUS_STYLES: Record<Status, { badge: string; dot: string }> = {
  Paid: { badge: "bg-chart-3/15 text-foreground", dot: "bg-chart-3" },
  Unpaid: { badge: "bg-muted text-muted-foreground", dot: "bg-muted-foreground/60" },
  Overdue: { badge: "bg-destructive/10 text-destructive", dot: "bg-destructive" },
};

function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const styles = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        styles.badge,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", styles.dot)} />
      {status}
    </span>
  );
}

/**
 * One looping 16s story: question, exact answer, change request, preview,
 * confirm. Each stage fades in at its start percentage and everything resets
 * together. Only applied when the visitor has not asked for reduced motion; with
 * reduced motion the elements keep their normal, fully visible styles.
 */
const CYCLE = "16s";
const rise = (name: string, start: number) =>
  `@keyframes ${name}{0%,${start - 3}%{opacity:0;transform:translateY(8px)}${start}%,93%{opacity:1;transform:none}98%,100%{opacity:0;transform:translateY(8px)}}`;
const swap = (name: string, at: number, visibleAfter: boolean) => {
  const [before, after] = visibleAfter ? [0, 1] : [1, 0];
  return `@keyframes ${name}{0%,${at}%{opacity:${before}}${at + 3}%,93%{opacity:${after}}98%,100%{opacity:${before}}}`;
};

const ANIMATION_CSS = `
${rise("sp-q1", 6)}
${rise("sp-a1", 14)}
${rise("sp-q2", 32)}
${rise("sp-pv", 42)}
${swap("sp-before", 66, false)}
${swap("sp-after", 66, true)}
@keyframes sp-row{0%,40%{background-color:transparent}44%,64%{background-color:color-mix(in oklch,var(--primary) 9%,transparent)}70%,100%{background-color:transparent}}
@keyframes sp-press{0%,60%{transform:none}63%{transform:scale(.96)}66%,100%{transform:none}}
@keyframes sp-undo{0%,66%{box-shadow:0 0 0 0 transparent}72%,86%{box-shadow:0 0 0 2px var(--primary)}92%,100%{box-shadow:0 0 0 0 transparent}}
@media (prefers-reduced-motion: no-preference){
.sp-q1{animation:sp-q1 ${CYCLE} ease-out infinite}
.sp-a1{animation:sp-a1 ${CYCLE} ease-out infinite}
.sp-q2{animation:sp-q2 ${CYCLE} ease-out infinite}
.sp-pv{animation:sp-pv ${CYCLE} ease-out infinite}
.sp-before{animation:sp-before ${CYCLE} linear infinite}
.sp-after{animation:sp-after ${CYCLE} linear infinite}
.sp-row{animation:sp-row ${CYCLE} linear infinite}
.sp-press{animation:sp-press ${CYCLE} ease-out infinite}
.sp-undo{animation:sp-undo ${CYCLE} ease-out infinite}
}
`;

function SheetTable() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-background">
      <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileSpreadsheet className="size-4 shrink-0 text-chart-3" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">Invoices</p>
            <p className="text-xs text-muted-foreground">{INVOICES.length} rows</p>
          </div>
        </div>
        <span className="hidden h-7 w-32 items-center rounded-md border border-border bg-muted/40 px-2 text-xs text-muted-foreground sm:flex">
          Search rows
        </span>
      </div>
      <table className="w-full table-fixed border-collapse text-left text-[0.8125rem]">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
            <th className="px-3 py-2 font-medium">Customer</th>
            <th className="w-24 px-3 py-2 text-right font-medium">Amount</th>
            <th className="hidden w-20 px-3 py-2 font-medium sm:table-cell">Due</th>
            <th className="w-[5.75rem] px-3 py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {INVOICES.map((row) => (
            <tr key={row.customer} className={cn(row.changing && "sp-row bg-primary/5")}>
              <td className="truncate px-3 py-2 font-medium text-foreground">{row.customer}</td>
              <td className="px-3 py-2 text-right text-foreground tabular-nums">{money(row.cents)}</td>
              <td className="hidden px-3 py-2 text-muted-foreground tabular-nums sm:table-cell">{row.due}</td>
              <td className="px-3 py-2">
                {row.changing ? (
                  // Both badges share one cell; the demo cross-fades them when the change is confirmed.
                  <span className="grid">
                    <StatusBadge status="Unpaid" className="sp-before col-start-1 row-start-1 justify-self-start" />
                    <StatusBadge status="Overdue" className="sp-after col-start-1 row-start-1 justify-self-start opacity-0" />
                  </span>
                ) : (
                  <StatusBadge status={row.status} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-auto border-t border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        Every edit is logged in the change history
      </p>
    </div>
  );
}

function UserBubble({ children, className }: { children: string; className?: string }) {
  return (
    <p
      className={cn(
        "ml-auto max-w-[90%] rounded-xl rounded-br-sm bg-primary px-3 py-2 text-[0.8125rem] leading-snug text-primary-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

function Assistant() {
  return (
    <div className="flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-lg shadow-foreground/10 sm:p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <span className="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground">
          <Sparkles className="size-3.5" aria-hidden="true" />
        </span>
        Assistant
      </div>

      <UserBubble className="sp-q1">How much is still unpaid?</UserBubble>

      <div className="sp-a1 rounded-xl rounded-bl-sm border border-border bg-background p-3">
        <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">{money(UNPAID_TOTAL_CENTS)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Sum of Amount where Status is Unpaid · {UNPAID.length} of {INVOICES.length} rows
        </p>
      </div>

      <UserBubble className="sp-q2">Mark unpaid invoices due before Nov 1 as Overdue</UserBubble>

      <div className="sp-pv rounded-xl rounded-bl-sm border border-border bg-background p-3">
        <p className="text-[0.8125rem] font-semibold text-foreground">{CHANGES.length} rows will change</p>
        <ul className="mt-2 divide-y divide-border text-xs">
          {CHANGES.map((row) => (
            <li key={row.customer} className="flex items-center justify-between gap-2 py-1.5">
              <span className="min-w-0 truncate text-foreground">{row.customer}</span>
              <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                Unpaid
                <span aria-hidden="true">→</span>
                <span className="font-medium text-destructive">Overdue</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <span className="sp-press inline-flex h-8 flex-1 items-center justify-center rounded-md bg-primary text-xs font-medium text-primary-foreground">
            Confirm
          </span>
          <span className="inline-flex h-8 flex-1 items-center justify-center rounded-md border border-border bg-background text-xs font-medium text-foreground">
            Cancel
          </span>
        </div>
      </div>

      <p className="mt-auto flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <Check className="size-3.5 shrink-0 text-chart-3" aria-hidden="true" />
        <span className="min-w-0 flex-1">Nothing changes until you confirm</span>
        <span className="sp-undo inline-flex shrink-0 items-center gap-1 rounded-md bg-background px-1.5 py-0.5 font-medium text-foreground">
          <Undo2 className="size-3.5" aria-hidden="true" />
          Undo
        </span>
      </p>
    </div>
  );
}

/**
 * Illustrative SheetPilot mock built from tokens only (no images). It is one
 * labelled image for assistive tech; the sample data is made up.
 */
export function ProductPreview() {
  return (
    <div
      role="img"
      aria-label={`SheetPilot preview: an invoices table beside the assistant. Asked how much is still unpaid, it answers ${money(UNPAID_TOTAL_CENTS)} and says which column and rows it added up. Asked to mark overdue invoices, it previews the ${CHANGES.length} rows that will change, with Confirm, Cancel and Undo.`}
      className="relative mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-primary/10 select-none"
    >
      <style>{ANIMATION_CSS}</style>
      <div className="flex items-center gap-1.5 border-b border-border bg-muted/50 px-3 py-2.5 sm:px-4 sm:py-3">
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="mx-auto flex h-6 w-56 max-w-[55%] items-center justify-center rounded-md bg-background/80 text-[0.6875rem] text-muted-foreground ring-1 ring-border">
          invoices.xlsx
        </span>
      </div>
      <div className="grid gap-3 bg-muted/30 p-3 sm:p-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-5 lg:p-6">
        <SheetTable />
        <Assistant />
      </div>
    </div>
  );
}
