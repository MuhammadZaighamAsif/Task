import Link from "next/link";
import { Activity, CreditCard, FileSpreadsheet, MessageSquare, TrendingUp, UserPlus, Users } from "lucide-react";
import { Notice, Panel, PlanPill, Pill, SeriesBars, StatCard, StatusPill, TD, TH, TableWrap } from "@/components/admin/parts";
import { formatMoney } from "@/lib/billing/format";
import { getAdminSetup, loadPayments, loadSnapshot } from "@/lib/admin/data";
import { compact, shortDate, timeAgo, unixDateTime, whole } from "@/lib/admin/format";
import {
  buildOverview,
  buildUserSummaries,
  countByStatus,
  mainCurrency,
  monthlyRecurringRevenue,
  revenueSince,
  signupSeries,
  usageSeries,
} from "@/lib/admin/metrics";

export const metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const now = new Date();
  const setup = getAdminSetup();
  const [snapshot, payments] = await Promise.all([loadSnapshot(), loadPayments()]);

  const stats = buildOverview(snapshot, now);
  const users = buildUserSummaries(snapshot, now);
  const signups = signupSeries(snapshot.users, now, 30);
  const activity = usageSeries(snapshot.usage, now, 14);

  const stripe = payments.ok ? payments.data : null;
  const thirtyDaysAgo = Math.floor(now.getTime() / 1000) - 30 * 86_400;
  const mrr = stripe ? monthlyRecurringRevenue(stripe.subscriptions) : {};
  const revenue = stripe ? revenueSince(stripe.payments, thirtyDaysAgo) : {};
  const currency = mainCurrency(mrr, revenue);
  const subStatus = stripe ? countByStatus(stripe.subscriptions) : {};
  const failed7d = stripe ? stripe.payments.filter((p) => p.status === "failed" && p.created >= Math.floor(now.getTime() / 1000) - 7 * 86_400) : [];
  const money = (minor: number | undefined) => (minor === undefined ? "—" : formatMoney(minor, currency));
  const unconfirmed = users.filter((u) => !u.confirmed && now.getTime() - Date.parse(u.createdAt) > 3 * 86_400_000).length;

  const attention: { key: string; tone: "bad" | "warn"; text: string; href: string }[] = [];
  if ((subStatus.past_due ?? 0) > 0) attention.push({ key: "pd", tone: "bad", text: `${subStatus.past_due} subscription${subStatus.past_due === 1 ? "" : "s"} past due`, href: "/admin/payments?sub=past_due" });
  if (failed7d.length > 0) attention.push({ key: "fp", tone: "bad", text: `${failed7d.length} failed payment${failed7d.length === 1 ? "" : "s"} in the last 7 days`, href: "/admin/payments?pay=failed" });
  if (unconfirmed > 0) attention.push({ key: "uc", tone: "warn", text: `${unconfirmed} account${unconfirmed === 1 ? "" : "s"} never confirmed their email (over 3 days)`, href: "/admin/users" });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="text-sm text-muted-foreground">Accounts, activity and money at a glance. Times are UTC.</p>
      </div>

      {snapshot.truncated ? (
        <Notice tone="warn" title="Very large account base">
          Some lists were cut at 20,000 rows, so totals are lower bounds.
        </Notice>
      ) : null}
      {!setup.stripe ? (
        <Notice title="Stripe isn't connected here">
          Set <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">STRIPE_SECRET_KEY</code> to see revenue and subscriptions.
        </Notice>
      ) : payments.ok === false ? (
        <Notice tone="warn" title="Stripe didn't answer">
          Money figures are hidden until it does. User figures below are unaffected.
        </Notice>
      ) : null}

      <section aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} label="Users" value={whole(stats.totalUsers)} hint={`${whole(stats.new7d)} new this week · ${whole(stats.guests)} guests not counted`} />
        <StatCard icon={CreditCard} label="Pro subscribers" value={whole(stats.proUsers)} hint={`${stats.proShare}% of users · ${whole(stats.trialsStarted)} trials started`} />
        <StatCard
          icon={TrendingUp}
          label="Monthly recurring revenue"
          value={stripe ? money(mrr[currency] ?? 0) : "—"}
          hint={stripe ? `${subStatus.active ?? 0} active · ${subStatus.trialing ?? 0} trialing` : "Needs Stripe"}
          tone={stripe ? "good" : "default"}
        />
        <StatCard icon={Activity} label="Active today" value={whole(stats.activeToday)} hint={`${whole(stats.active7d)} active in 7 days`} />
      </section>

      <section aria-label="More figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={UserPlus} label="New sign-ups" value={whole(stats.newToday)} hint={`today · ${whole(stats.new7d)} in 7 days · ${whole(stats.new30d)} in 30 days`} />
        <StatCard icon={MessageSquare} label="AI messages today" value={whole(stats.messagesToday)} hint={`${whole(stats.healthChecksToday)} health checks · ${whole(stats.importsToday)} imports`} />
        <StatCard icon={FileSpreadsheet} label="Spreadsheets" value={whole(stats.spreadsheets)} hint={`${compact(stats.rowsStored)} rows stored`} />
        <StatCard
          icon={CreditCard}
          label="Net revenue, 30 days"
          value={stripe ? money(revenue[currency]?.net ?? 0) : "—"}
          hint={stripe ? `${revenue[currency]?.payments ?? 0} payments · ${revenue[currency]?.failed ?? 0} failed` : "Needs Stripe"}
        />
      </section>

      {attention.length > 0 ? (
        <Panel title="Needs attention" description="Things a person should look at.">
          <ul className="flex flex-col divide-y divide-border">
            {attention.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="flex items-center gap-2 text-sm">
                  <Pill tone={item.tone}>{item.tone === "bad" ? "Urgent" : "Check"}</Pill>
                  {item.text}
                </span>
                <Link href={item.href} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                  Open
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Sign-ups, last 30 days" description="Real accounts per day.">
          <SeriesBars points={signups} label="Sign-ups per day" unit="sign-ups" />
        </Panel>
        <Panel title="Activity, last 14 days" description="AI messages, health checks and imports, all accounts.">
          <SeriesBars points={activity} label="Metered actions per day" unit="actions" />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Newest users"
          action={
            <Link href="/admin/users" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              All users
            </Link>
          }
        >
          {users.length === 0 ? (
            <p className="text-sm text-muted-foreground">No accounts yet.</p>
          ) : (
            <TableWrap label="Newest users">
              <table className="w-full border-collapse">
                <thead className="bg-muted/50">
                  <tr>
                    <th className={TH}>User</th>
                    <th className={TH}>Plan</th>
                    <th className={TH}>Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.slice(0, 8).map((user) => (
                    <tr key={user.id}>
                      <td className={TD}>
                        <Link href={`/admin/users/${user.id}`} className="font-medium text-foreground underline-offset-4 hover:underline">
                          {user.email}
                        </Link>
                      </td>
                      <td className={TD}>
                        <PlanPill plan={user.plan} />
                      </td>
                      <td className={`${TD} whitespace-nowrap text-muted-foreground`} title={shortDate(user.createdAt)}>
                        {timeAgo(user.createdAt, now)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>

        <Panel
          title="Latest payments"
          action={
            <Link href="/admin/payments" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              All payments
            </Link>
          }
        >
          {!stripe ? (
            <p className="text-sm text-muted-foreground">Connect Stripe to see payments here.</p>
          ) : stripe.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments in the last 90 days.</p>
          ) : (
            <TableWrap label="Latest payments">
              <table className="w-full border-collapse">
                <thead className="bg-muted/50">
                  <tr>
                    <th className={TH}>Customer</th>
                    <th className={TH}>Amount</th>
                    <th className={TH}>Status</th>
                    <th className={TH}>When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {stripe.payments.slice(0, 8).map((payment) => (
                    <tr key={payment.id}>
                      <td className={`${TD} max-w-48 truncate`}>{payment.email ?? "—"}</td>
                      <td className={`${TD} tabular-nums`}>{formatMoney(payment.amount, payment.currency)}</td>
                      <td className={TD}>
                        <StatusPill status={payment.refunded ? "refunded" : payment.status} />
                      </td>
                      <td className={`${TD} whitespace-nowrap text-muted-foreground`}>{unixDateTime(payment.created)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>
      </div>
    </div>
  );
}
