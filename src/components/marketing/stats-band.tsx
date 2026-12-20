import { Calculator, FileSpreadsheet, FunctionSquare, Undo2, type LucideIcon } from "lucide-react";

const STATS: readonly { icon: LucideIcon; value: string; label: string }[] = [
  { icon: Calculator, value: "100%", label: "of totals calculated by code, never by the AI" },
  { icon: Undo2, value: "1 click", label: "to undo any edit or assistant change" },
  { icon: FunctionSquare, value: "0", label: "formulas to write or break" },
  { icon: FileSpreadsheet, value: "3 ways in", label: "Excel, CSV or a Google Sheets link" },
];

/** A quiet strip of the product's promises, between the hero and the comparison. Facts only, no invented customer numbers. */
export function StatsBand() {
  return (
    <section aria-label="SheetPilot at a glance" className="border-b border-border bg-muted/30">
      <ul className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-4 gap-y-8 px-4 py-10 sm:px-6 lg:grid-cols-4 lg:gap-8">
        {STATS.map(({ icon: Icon, value, label }) => (
          <li key={value} className="sp-reveal flex flex-col items-center text-center lg:flex-row lg:items-start lg:gap-4 lg:text-left">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary dark:text-foreground">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="mt-3 min-w-0 lg:mt-0">
              <p className="sp-text-gradient text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{value}</p>
              <p className="mt-1 text-sm text-pretty text-muted-foreground">{label}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
