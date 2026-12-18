import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function DashboardNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
        <Compass aria-hidden="true" className="size-6" />
      </span>
      <p className="mt-5 text-sm font-medium tabular-nums text-muted-foreground">404</p>
      <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground">Page not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "mt-6")}>
        Back to overview
      </Link>
    </div>
  );
}
