import Link from "next/link";
import { Eye } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";
import { formatCell, isNumericType } from "@/components/data/format";
import { SHARE_PAGE_SIZE, sharePath } from "@/lib/data/share";
import type { SharedRow, SharedSheet } from "@/lib/data/share-store-types";
import { cn } from "@/lib/utils";

function updated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

/** The read-only page a visitor sees. Plain markup: no state, no scripts, so it works anywhere. */
export function SharedSheetView({ token, sheet, rows, page, pages }: { token: string; sheet: SharedSheet; rows: SharedRow[]; page: number; pages: number }) {
  const first = sheet.rowCount === 0 ? 0 : (page - 1) * SHARE_PAGE_SIZE + 1;
  const last = (page - 1) * SHARE_PAGE_SIZE + rows.length;
  const href = (n: number) => `${sharePath(token)}${n > 1 ? `?page=${n}` : ""}`;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo />
          <Link href="/" className={cn(buttonVariants({ size: "sm" }), "h-9 px-3")}>
            Try SheetPilot free
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
            <Eye className="size-3.5" aria-hidden="true" />
            Shared with you · read-only
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{sheet.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {sheet.rowCount.toLocaleString("en-US")} {sheet.rowCount === 1 ? "row" : "rows"} · {sheet.columns.length}{" "}
            {sheet.columns.length === 1 ? "column" : "columns"}
            {updated(sheet.updatedAt) ? ` · updated ${updated(sheet.updatedAt)}` : ""}
          </p>
        </div>

        {sheet.columns.length === 0 || rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-12 text-center text-sm text-muted-foreground">
            This spreadsheet has no rows yet.
          </p>
        ) : (
          <div className="max-h-[calc(100dvh-16rem)] min-h-64 overflow-auto rounded-xl border border-border">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-muted">
                <tr>
                  <th scope="col" className="w-12 border-b border-border px-3 py-2 text-right text-xs font-medium text-muted-foreground tabular-nums">
                    #
                  </th>
                  {sheet.columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={cn(
                        "whitespace-nowrap border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground",
                        isNumericType(column.type) ? "text-right" : "text-left",
                      )}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.position} className="border-b border-border/60 last:border-b-0 even:bg-muted/30">
                    <td className="px-3 py-2 text-right text-xs text-muted-foreground tabular-nums">{first + i}</td>
                    {sheet.columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn("max-w-80 truncate px-3 py-2", isNumericType(column.type) ? "text-right tabular-nums" : "text-left")}
                        title={formatCell(row.data[column.key], column.type, column.currency)}
                      >
                        {formatCell(row.data[column.key], column.type, column.currency)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 ? (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm">
            <p className="text-muted-foreground tabular-nums">
              Rows {first.toLocaleString("en-US")} to {last.toLocaleString("en-US")} of {sheet.rowCount.toLocaleString("en-US")}
            </p>
            <div className="flex gap-2">
              {page > 1 ? (
                <Link href={href(page - 1)} className={cn(buttonVariants({ variant: "outline" }), "h-9 px-3")}>
                  Previous
                </Link>
              ) : null}
              {page < pages ? (
                <Link href={href(page + 1)} className={cn(buttonVariants({ variant: "outline" }), "h-9 px-3")}>
                  Next
                </Link>
              ) : null}
            </div>
          </nav>
        ) : null}
      </main>

      <footer className="border-t border-border px-4 py-4 text-center text-xs text-muted-foreground">
        Shared with SheetPilot. The owner can stop sharing at any time.
      </footer>
    </div>
  );
}
