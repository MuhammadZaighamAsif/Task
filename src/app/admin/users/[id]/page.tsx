import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Notice, Panel, PlanPill, Pill, SeriesBars, StatusPill, TD, TH, TableWrap } from "@/components/admin/parts";
import { getAdminSetup, loadCustomerBilling, loadUserDetail, stripeDashboardUrl } from "@/lib/admin/data";
import { shortDate, timeAgo, unixDateTime, unixShortDate, whole } from "@/lib/admin/format";
import { usageSeries } from "@/lib/admin/metrics";
import { formatMoney } from "@/lib/billing/format";

export const metadata = { title: "User" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium break-words">{children}</dd>
    </div>
  );
}

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await loadUserDetail(id);
  if (!user) notFound();

  const now = new Date();
  const customerId = user.profile?.stripeCustomerId ?? null;
  const billing = customerId ? await loadCustomerBilling(customerId) : null;
  const setup = getAdminSetup();
  const activity = usageSeries(user.usage, now, 30);
  const sum = (kind: "npc_message" | "generation" | "regeneration") => user.usage.filter((u) => u.kind === kind).reduce((total, u) => total + u.count, 0);
  const plan = user.profile?.plan ?? "free";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/users" className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          <ArrowLeft aria-hidden="true" className="size-4" />
          All users
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight break-all">{user.email}</h1>
          <PlanPill plan={plan} />
          {!user.confirmed ? <Pill tone="warn">Email not confirmed</Pill> : null}
        </div>
        {user.profile?.displayName ? <p className="text-sm text-muted-foreground">{user.profile.displayName}</p> : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Account" className="lg:col-span-2">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label="Joined">
              {shortDate(user.createdAt)} <span className="font-normal text-muted-foreground">({timeAgo(user.createdAt, now)})</span>
            </Fact>
            <Fact label="Last sign-in">{user.lastSignInAt ? `${shortDate(user.lastSignInAt)} (${timeAgo(user.lastSignInAt, now)})` : "Never"}</Fact>
            <Fact label="Plan">{plan === "pro" ? "Pro" : "Free"}</Fact>
            <Fact label="Plan renews">{user.profile?.planRenewsAt ? shortDate(user.profile.planRenewsAt) : "—"}</Fact>
            <Fact label="Trial">{user.profile?.trialUsedAt ? `Used ${shortDate(user.profile.trialUsedAt)}` : "Not used"}</Fact>
            <Fact label="Weekly report email">{user.profile?.weeklyReport ? "On" : "Off"}</Fact>
            <Fact label="User ID">
              <span className="font-mono text-xs">{user.id}</span>
            </Fact>
            <Fact label="Stripe customer">
              {customerId ? (
                <a
                  href={stripeDashboardUrl("customers", customerId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs text-primary underline-offset-4 hover:underline"
                >
                  {customerId}
                  <ExternalLink aria-hidden="true" className="size-3" />
                  <span className="sr-only">(opens Stripe in a new tab)</span>
                </a>
              ) : (
                "None"
              )}
            </Fact>
          </dl>
        </Panel>

        <Panel title="Usage, 30 days" description="Metered actions per day.">
          <SeriesBars points={activity} label="Actions per day" unit="actions" />
          <dl className="mt-4 grid grid-cols-3 gap-2">
            <Fact label="AI messages">{whole(sum("npc_message"))}</Fact>
            <Fact label="Health checks">{whole(sum("generation"))}</Fact>
            <Fact label="Imports">{whole(sum("regeneration"))}</Fact>
          </dl>
        </Panel>
      </div>

      <Panel title="Spreadsheets" description="Names and sizes only. Contents are private to the account.">
        {user.spreadsheets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No spreadsheets yet.</p>
        ) : (
          <div className="flex flex-col gap-3">
            <TableWrap label="Spreadsheets">
              <table className="w-full border-collapse">
                <thead className="bg-muted/50">
                  <tr>
                    <th className={TH}>Name</th>
                    <th className={TH}>Source file</th>
                    <th className={`${TH} text-right`}>Rows</th>
                    <th className={TH}>Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {user.spreadsheets.map((sheet) => (
                    <tr key={sheet.id}>
                      <td className={`${TD} font-medium`}>{sheet.name}</td>
                      <td className={`${TD} text-muted-foreground`}>{sheet.sourceFilename ?? "—"}</td>
                      <td className={`${TD} text-right tabular-nums`}>{whole(sheet.rowCount)}</td>
                      <td className={`${TD} whitespace-nowrap text-muted-foreground`}>{shortDate(sheet.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            <p className="text-xs text-muted-foreground">
              {whole(user.changesTotal)} edits recorded{user.lastChangeAt ? `, the last ${timeAgo(user.lastChangeAt, now)}` : ""} · {whole(user.chatThreads)} assistant conversations
            </p>
          </div>
        )}
      </Panel>

      <Panel title="Billing" description="Read from Stripe.">
        {!customerId ? (
          <p className="text-sm text-muted-foreground">This account has never started a checkout.</p>
        ) : !setup.stripe ? (
          <Notice title="Stripe isn't connected here" />
        ) : billing && !billing.ok ? (
          <Notice tone="warn" title="Stripe didn't answer">
            Try again in a moment.
          </Notice>
        ) : billing && billing.ok ? (
          <div className="flex flex-col gap-5">
            <div>
              <h3 className="mb-2 text-sm font-medium">Subscriptions</h3>
              {billing.data.subscriptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">None.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                  {billing.data.subscriptions.map((sub) => (
                    <li key={sub.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                      <span className="flex flex-wrap items-center gap-2">
                        <StatusPill status={sub.status} />
                        <span className="tabular-nums">
                          {formatMoney(sub.periodAmount, sub.currency)} / {sub.intervalCount > 1 ? `${sub.intervalCount} ` : ""}
                          {sub.interval}
                        </span>
                        {sub.cancelAtPeriodEnd ? <Pill tone="warn">Cancels at period end</Pill> : null}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {sub.periodEnd ? `Period ends ${unixShortDate(sub.periodEnd)}` : `Since ${unixShortDate(sub.createdAt)}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-sm font-medium">Recent payments</h3>
              {billing.data.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">None.</p>
              ) : (
                <TableWrap label="Payments">
                  <table className="w-full border-collapse">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className={TH}>Date</th>
                        <th className={TH}>Amount</th>
                        <th className={TH}>Status</th>
                        <th className={TH}>Card</th>
                        <th className={TH}>Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {billing.data.payments.map((payment) => (
                        <tr key={payment.id}>
                          <td className={`${TD} whitespace-nowrap`}>{unixDateTime(payment.created)}</td>
                          <td className={`${TD} tabular-nums`}>{formatMoney(payment.amount, payment.currency)}</td>
                          <td className={TD}>
                            <StatusPill status={payment.refunded ? "refunded" : payment.status} />
                          </td>
                          <td className={`${TD} text-muted-foreground`}>{payment.card ?? "—"}</td>
                          <td className={TD}>
                            {payment.receiptUrl ? (
                              <a href={payment.receiptUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-4 hover:underline">
                                View
                                <span className="sr-only"> receipt (opens in a new tab)</span>
                              </a>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              )}
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
