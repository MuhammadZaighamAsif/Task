import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function DatasetNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
        <FileQuestion aria-hidden="true" className="size-6" />
      </span>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">We couldn&apos;t find that spreadsheet</h1>
        <p className="text-sm text-muted-foreground">It may have been deleted, or the link may be wrong. Your other spreadsheets are safe.</p>
      </div>
      <Link href="/dashboard/data" className={cn(buttonVariants({ size: "lg" }), "h-11 sm:h-9")}>
        Back to My data
      </Link>
    </div>
  );
}
