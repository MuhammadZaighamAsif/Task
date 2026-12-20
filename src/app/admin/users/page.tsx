import Link from "next/link";
import { Download, Search } from "lucide-react";
import { Notice, Panel, Pager, PlanPill, Pill, TD, TH, TableWrap } from "@/components/admin/parts";
import { loadSnapshot } from "@/lib/admin/data";
import { firstParam, queryString, shortDate, timeAgo, whole } from "@/lib/admin/format";
import { buildUserSummaries, filterUsers, paginate } from "@/lib/admin/metrics";

export const metadata = { title: "Users" };

const PER_PAGE = 25;
const PLANS = [
  { value: "all", label: "All plans" },
  { value: "pro", label: "Pro" },
  { value: "free", label: "Free" },
] as const;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminUsersPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = firstParam(params.q);
  const planParam = firstParam(params.plan);
  const plan = planParam === "pro" || planParam === "free" ? planParam : "all";
  const requestedPage = Number.parseInt(firstParam(params.page, 6), 10);

  const now = new Date();
  const snapshot = await loadSnapshot();
  const all = buildUserSummaries(snapshot, now);
  const filtered = filterUsers(all, { query: q, plan });
  const result = paginate(filtered, Number.isFinite(requestedPage) ? requestedPage : 1, PER_PAGE);
  const filterParams = { q, plan: plan === "all" ? undefined : plan };
  const href = (page: number) => `/admin/users${queryString({ ...filterParams, page: page > 1 ? page : undefined })}`;
  const exportHref = `/admin/users/export${queryString(filterParams)}`;
  const filtering = q !== "" || plan !== "all";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">
            {whole(all.length)} accounts. Guests are not listed. You see account details and counts, never anyone&apos;s spreadsheet contents or chats.
          </p>
        </div>
        <a
          href={exportHref}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Download aria-hidden="true" className="size-4" />
          Export CSV
        </a>
      </div>

      {snapshot.truncated ? (
        <Notice tone="warn" title="Very large account base">
          Only the first 20,000 accounts are listed.
        </Notice>
      ) : null}

      <Panel title="All users">
        <div className="flex flex-col gap-4">
          <form action="/admin/users" method="get" role="search" className="flex flex-wrap items-center gap-2">
            <label htmlFor="admin-user-search" className="sr-only">
              Search by email, name or ID
            </label>
            <div className="relative min-w-56 flex-1">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="admin-user-search"
                name="q"
                type="search"
                defaultValue={q}
                maxLength={100}
                placeholder="Search by email, name or ID"
                className="h-9 w-full rounded-md border border-input bg-background pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            </div>
            <label htmlFor="admin-user-plan" className="sr-only">
              Plan
            </label>
            <select
              id="admin-user-plan"
              name="plan"
              defaultValue={plan}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {PLANS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              Search
            </button>
            {filtering ? (
              <Link href="/admin/users" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Clear
              </Link>
            ) : null}
          </form>

          {result.total === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{filtering ? "No users match that search." : "No accounts yet."}</p>
          ) : (
            <TableWrap label="Users">
              <table className="w-full border-collapse">
                <thead className="bg-muted/50">
                  <tr>
                    <th className={TH}>User</th>
                    <th className={TH}>Plan</th>
                    <th className={TH}>Joined</th>
                    <th className={TH}>Last sign-in</th>
                    <th className={`${TH} text-right`}>Sheets</th>
                    <th className={`${TH} text-right`}>Rows</th>
                    <th className={`${TH} text-right`}>Actions, 7d</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.items.map((user) => (
                    <tr key={user.id} className="hover:bg-muted/30">
                      <td className={TD}>
                        <Link href={`/admin/users/${user.id}`} className="font-medium text-foreground underline-offset-4 hover:underline">
                          {user.email}
                        </Link>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          {user.name ? <span>{user.name}</span> : null}
                          {!user.confirmed ? <Pill tone="warn">Unconfirmed</Pill> : null}
                        </div>
                      </td>
                      <td className={TD}>
                        <PlanPill plan={user.plan} />
                      </td>
                      <td className={`${TD} whitespace-nowrap text-muted-foreground`} title={shortDate(user.createdAt)}>
                        {timeAgo(user.createdAt, now)}
                      </td>
                      <td className={`${TD} whitespace-nowrap text-muted-foreground`}>{user.lastSignInAt ? timeAgo(user.lastSignInAt, now) : "Never"}</td>
                      <td className={`${TD} text-right tabular-nums`}>{whole(user.spreadsheets)}</td>
                      <td className={`${TD} text-right tabular-nums`}>{whole(user.rows)}</td>
                      <td className={`${TD} text-right tabular-nums`}>{whole(user.actions7d)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
          <Pager page={result.page} pages={result.pages} total={result.total} href={href} />
        </div>
      </Panel>
    </div>
  );
}
