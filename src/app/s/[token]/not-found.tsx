import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function SharedNotFound() {
  return (
    <main id="main-content" className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <div className="max-w-md">
        <h1 className="text-2xl font-semibold tracking-tight">This link isn&apos;t available</h1>
        <p className="mt-2 text-muted-foreground">
          The owner may have stopped sharing this spreadsheet, or the address is mistyped. Ask them for a new link.
        </p>
      </div>
      <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
        Go to SheetPilot
      </Link>
    </main>
  );
}
