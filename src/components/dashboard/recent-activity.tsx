import Link from "next/link";
import { Activity } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { relativeTime } from "@/components/data/format";
import type { RecentChange } from "@/components/data/server";
import { datasetPath } from "@/lib/data/slug";

const ACTORS = { user: "You", assistant: "Assistant", system: "System" } as const;

export function RecentActivity({ changes = [] }: { changes?: RecentChange[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
        <CardDescription>The latest changes to your spreadsheets.</CardDescription>
      </CardHeader>
      <CardContent>
        {changes.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center">
            <span className="grid size-9 place-items-center rounded-full bg-muted text-muted-foreground">
              <Activity aria-hidden="true" className="size-4" />
            </span>
            <p className="text-sm font-medium text-foreground">No activity yet</p>
            <p className="max-w-xs text-sm text-muted-foreground">Edits you or the assistant make will show up here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {changes.map((change) => (
              <li key={change.id} className="py-2.5">
                <Link
                  href={datasetPath(change.datasetSlug ?? change.datasetId)}
                  className="block rounded outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <span className="text-sm text-foreground">{change.summary}</span>
                </Link>
                <p className="text-xs text-muted-foreground">
                  {ACTORS[change.actor]}
                  {change.datasetName ? ` · ${change.datasetName}` : ""} · {relativeTime(change.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
