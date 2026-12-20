import { loadSnapshot } from "@/lib/admin/data";
import { firstParam } from "@/lib/admin/format";
import { buildUserSummaries, filterUsers, usersToCsv } from "@/lib/admin/metrics";

export const dynamic = "force-dynamic";

/** The user list as a spreadsheet file. Admins only; loadSnapshot() checks that. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = firstParam(url.searchParams.get("q") ?? undefined);
  const planParam = url.searchParams.get("plan");
  const plan = planParam === "pro" || planParam === "free" ? planParam : "all";

  const snapshot = await loadSnapshot();
  const users = filterUsers(buildUserSummaries(snapshot, new Date()), { query: q, plan });
  const day = new Date().toISOString().slice(0, 10);

  return new Response(`\uFEFF${usersToCsv(users)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="users-${day}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
