import { Check, ShieldCheck, Undo2 } from "lucide-react";
import { siteConfig } from "@/config/site";

const BENEFITS = [
  "Start free, no credit card required",
  "Your data is private and protected by row-level security",
  "Upgrade, downgrade or cancel any time from Billing",
] as const;

const ROWS = [
  { name: "Ayesha Khan", plan: "Standard", amount: "13,500", status: "Paid", flagged: false },
  { name: "Bilal Raza", plan: "Basic", amount: "4,500", status: "Overdue", flagged: true },
  { name: "Hira Siddiqui", plan: "Premium", amount: "28,000", status: "Overdue", flagged: true },
  { name: "Usman Hussain", plan: "Standard", amount: "13,500", status: "Paid", flagged: false },
] as const;

/** The panel beside the sign-in and sign-up forms: what the product does, shown rather than told. */
export function AuthShowcase() {
  return (
    <aside className="relative hidden overflow-hidden border-l border-border bg-gradient-to-br from-primary/10 via-muted/40 to-background lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-50 [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:22px_22px]"
      />
      <div className="relative max-w-md space-y-8">
        <p className="text-3xl font-semibold tracking-tight text-foreground text-balance">{siteConfig.tagline}</p>

        <div aria-hidden="true" className="overflow-hidden rounded-2xl bg-card shadow-xl ring-1 ring-foreground/10">
          <div className="grid grid-cols-[1.4fr_1fr_0.9fr_0.9fr] gap-2 border-b border-border bg-muted px-4 py-2 text-xs font-medium text-muted-foreground">
            <span>Customer</span>
            <span>Plan</span>
            <span className="text-right">Amount</span>
            <span>Status</span>
          </div>
          {ROWS.map((row) => (
            <div
              key={row.name}
              className={`grid grid-cols-[1.4fr_1fr_0.9fr_0.9fr] gap-2 border-b border-border px-4 py-2 text-xs last:border-b-0 ${row.flagged ? "bg-primary/10" : ""}`}
            >
              <span className="truncate font-medium text-foreground">{row.name}</span>
              <span className="text-muted-foreground">{row.plan}</span>
              <span className="text-right tabular-nums text-foreground">{row.amount}</span>
              <span className={row.flagged ? "font-medium text-primary" : "text-muted-foreground"}>{row.status}</span>
            </div>
          ))}
          <div className="space-y-2 bg-muted/50 px-4 py-3 text-xs">
            <p className="w-fit rounded-xl rounded-br-sm bg-primary px-3 py-1.5 text-primary-foreground">Which invoices are overdue?</p>
            <p className="rounded-xl rounded-bl-sm bg-card px-3 py-2 text-foreground ring-1 ring-foreground/10">
              2 invoices are overdue, together <span className="font-semibold">PKR 32,500</span>. I can mark them for a reminder. You&apos;ll see a preview first.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className="rounded-md bg-primary px-2.5 py-1 font-medium text-primary-foreground">Confirm change</span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Undo2 className="size-3" /> Undo any time
              </span>
            </div>
          </div>
        </div>

        <ul className="space-y-3">
          {BENEFITS.map((benefit) => (
            <li key={benefit} className="flex items-start gap-3 text-sm text-muted-foreground">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <Check className="size-3" aria-hidden="true" />
              </span>
              {benefit}
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          Numbers come from code, not guesses. Every change is previewed first.
        </p>
      </div>
    </aside>
  );
}
