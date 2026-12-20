import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, CreditCard, ExternalLink, RotateCcw, TrendingUp, Wallet } from "lucide-react";
import { Notice, Panel, Pill, StatCard, StatusPill, TD, TH, TableWrap } from "@/components/admin/parts";
import { getAdminSetup, loadPayments, stripeDashboardUrl } from "@/lib/admin/data";
import { firstParam, queryString, unixDateTime, unixShortDate, whole } from "@/lib/admin/format";
import { countByStatus, mainCurrency, monthlyAmount, monthlyRecurringRevenue, revenueSince } from "@/lib/admin/metrics";
import { formatMoney } from "@/lib/billing/format";

export const metadata = { title: "Payments" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAY_FILTERS = [
  { value: "all", label: "All" },
  { value: "succeeded", label: "Paid" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
] as const;
const SUB_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "trialing", label: "Trial" },
  { value: "past_due", label: "Past due" },
  { value: "canceled", label: "Canceled" },
] as const;

function FilterLinks({
  options,
  current,
  name,
  other,
}: {
  options: readonly { value: string; label: string }[];
  current: string;
  name: "pay" | "sub";
  other: Record<string, string | undefined>;
}) {
  return (
    <nav aria-label={name === "pay" ? "Filter payments" : "Filter subscriptions"} className="flex flex-wrap justify-end gap-1.5">
      {options.map((option) => {
        const active = option.value === current;
        return (
          <Link
            key={option.value}
            href={`/admin/payments${queryString({ ...other, [name]: option.value === "all" ? undefined : option.value })}`}
            aria-current={active ? "true" : undefined}
            className={
              active
                ? "rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                : "rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
            }
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

function StripeLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
      {children}
      <ExternalLink aria-hidden="true" className="size-3" />
      <span className="sr-only"> (opens Stripe in a new tab)</span>
    </a>
  );
}

export default async function AdminPaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const payParam = firstParam(params.pay);
  const subParam = firstParam(params.sub);
  const payFilter = PAY_FILTERS.some((f) => f.value === payParam) ? payParam : "all";
  const subFilter = SUB_FILTERS.some((f) => f.value === subParam) ? subParam : "all";

  const setup = getAdminSetup();
  const result = await loadPayments();

  if (!result.ok) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">Payments</h1>
        {result.reason === "not_configured" ? (
          <Notice title="Stripe isn't connected here">
            Set <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">STRIPE_SECRET_KEY</code> on the server to see payments and subscriptions.
          </Notice>
        ) : (
          <Notice tone="warn" title="Stripe didn't answer">
            Nothing was changed. Reload in a moment.
          </Notice>
        )}
      </div>
    );
  }

  const { payments, subscriptions, truncated } = result.data;
  const nowSeconds = Math.floor(new Date().getTime() / 1000);
  const mrr = monthlyRecurringRevenue(subscriptions);
  const revenue = revenueSince(payments, nowSeconds - 30 * 86_400);
  const currency = mainCurrency(mrr, revenue);
  const statuses = countByStatus(subscriptions);
  const month = revenue[currency];
  const money = (minor: number) => formatMoney(minor, currency);

  const visiblePayments = payments.filter((p) =>
    payFilter === "all" ? true : payFilter === "refunded" ? p.refunded || p.amountRefunded > 0 : p.status === payFilter,
  );
  const visibleSubs = subscriptions.filter((s) => subFilter === "all" || s.status === subFilter);
  const failed = payments.filter((p) => p.status === "failed").slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Payments</h1>
        {setup.stripeTestMode ? <Pill tone="warn">Test mode</Pill> : null}
      </div>

      {truncated ? (
        <Notice tone="warn" title="Showing the most recent records">
          Stripe holds more than this page reads (500 payments, 500 subscriptions), so totals can be lower than real.
        </Notice>
      ) : null}

      <section aria-label="Revenue" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={TrendingUp} label="Monthly recurring revenue" value={money(mrr[currency] ?? 0)} hint="Active and past-due subscriptions" tone="good" />
        <StatCard icon={Wallet} label="Gross, 30 days" value={money(month?.gross ?? 0)} hint={`${whole(month?.payments ?? 0)} paid`} />
        <StatCard icon={RotateCcw} label="Refunded, 30 days" value={money(month?.refunded ?? 0)} hint={`${money(month?.net ?? 0)} net`} />
        <StatCard
          icon={CreditCard}
          label="Subscriptions"
          value={whole((statuses.active ?? 0) + (statuses.trialing ?? 0) + (statuses.past_due ?? 0))}
          hint={`${statuses.active ?? 0} active · ${statuses.trialing ?? 0} trial · ${statuses.past_due ?? 0} past due · ${statuses.canceled ?? 0} canceled`}
          tone={(statuses.past_due ?? 0) > 0 ? "bad" : "default"}
        />
      </section>

      {failed.length > 0 ? (
        <Panel title="Recent failed payments" description="Cards that were declined. Stripe retries and emails the customer.">
          <ul className="flex flex-col divide-y divide-border">
            {failed.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <span className="flex items-center gap-2 text-sm">
                  <AlertTriangle aria-hidden="true" className="size-4 text-destructive" />
                  <span className="font-medium">{payment.email ?? "Unknown customer"}</span>
                  <span className="text-muted-foreground tabular-nums">{formatMoney(payment.amount, payment.currency)}</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {payment.failureMessage ?? "Declined"} · {unixDateTime(payment.created)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel
        title="Payments"
        description="The last 90 days."
        action={<FilterLinks options={PAY_FILTERS} current={payFilter} name="pay" other={{ sub: subFilter === "all" ? undefined : subFilter }} />}
      >
        {visiblePayments.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{payFilter === "all" ? "No payments in the last 90 days." : "Nothing matches this filter."}</p>
        ) : (
          <TableWrap label="Payments">
            <table className="w-full border-collapse">
              <thead className="bg-muted/50">
                <tr>
                  <th className={TH}>Date</th>
                  <th className={TH}>Customer</th>
                  <th className={TH}>Amount</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>Card</th>
                  <th className={TH}>Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visiblePayments.slice(0, 100).map((payment) => (
                  <tr key={payment.id} className="hover:bg-muted/30">
                    <td className={`${TD} whitespace-nowrap`}>{unixDateTime(payment.created)}</td>
                    <td className={`${TD} max-w-56 truncate`}>{payment.email ?? "—"}</td>
                    <td className={`${TD} tabular-nums`}>
                      {formatMoney(payment.amount, payment.currency)}
                      {payment.amountRefunded > 0 ? (
                        <span className="block text-xs text-muted-foreground">−{formatMoney(payment.amountRefunded, payment.currency)} refunded</span>
                      ) : null}
                    </td>
                    <td className={TD}>
                      <StatusPill status={payment.refunded ? "refunded" : payment.status} />
                    </td>
                    <td className={`${TD} whitespace-nowrap text-muted-foreground`}>{payment.card ?? "—"}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      <span className="flex items-center gap-3">
                        {payment.receiptUrl ? (
                          <a href={payment.receiptUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-4 hover:underline">
                            Receipt
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        ) : null}
                        <StripeLink href={stripeDashboardUrl("payments", payment.id)}>Stripe</StripeLink>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        {visiblePayments.length > 100 ? <p className="mt-2 text-xs text-muted-foreground">Showing the latest 100 of {whole(visiblePayments.length)}.</p> : null}
      </Panel>

      <Panel
        title="Subscriptions"
        action={<FilterLinks options={SUB_FILTERS} current={subFilter} name="sub" other={{ pay: payFilter === "all" ? undefined : payFilter }} />}
      >
        {visibleSubs.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{subFilter === "all" ? "No subscriptions yet." : "Nothing matches this filter."}</p>
        ) : (
          <TableWrap label="Subscriptions">
            <table className="w-full border-collapse">
              <thead className="bg-muted/50">
                <tr>
                  <th className={TH}>Customer</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>Price</th>
                  <th className={TH}>Per month</th>
                  <th className={TH}>Period ends</th>
                  <th className={TH}>Started</th>
                  <th className={TH}>Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleSubs.slice(0, 100).map((sub) => (
                  <tr key={sub.id} className="hover:bg-muted/30">
                    <td className={`${TD} max-w-56 truncate`}>{sub.email ?? "—"}</td>
                    <td className={TD}>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <StatusPill status={sub.status} />
                        {sub.cancelAtPeriodEnd ? <Pill tone="warn">Ends</Pill> : null}
                      </span>
                    </td>
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>
                      {formatMoney(sub.periodAmount, sub.currency)} / {sub.intervalCount > 1 ? `${sub.intervalCount} ` : ""}
                      {sub.interval}
                    </td>
                    <td className={`${TD} tabular-nums`}>{formatMoney(Math.round(monthlyAmount(sub)), sub.currency)}</td>
                    <td className={`${TD} whitespace-nowrap text-muted-foreground`}>{sub.periodEnd ? unixShortDate(sub.periodEnd) : "—"}</td>
                    <td className={`${TD} whitespace-nowrap text-muted-foreground`}>{unixShortDate(sub.createdAt)}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      <StripeLink href={stripeDashboardUrl("subscriptions", sub.id)}>Stripe</StripeLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
