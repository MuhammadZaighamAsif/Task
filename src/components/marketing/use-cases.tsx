import { Package, Receipt, Truck, Users, type LucideIcon } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";

const CASES: readonly {
  icon: LucideIcon;
  title: string;
  sheet: string;
  prompts: readonly string[];
}[] = [
  {
    icon: Receipt,
    title: "Invoices and payments",
    sheet: "Customer, Amount, Due date, Status",
    prompts: ["How much is still unpaid?", "Mark Hanif Traders as Paid", "Total unpaid by customer"],
  },
  {
    icon: Package,
    title: "Inventory and stock",
    sheet: "SKU, Product, Quantity, Reorder level",
    prompts: ["Which SKUs have fewer than 10 left?", "Set Reorder level to 20 for cables", "Find duplicate SKUs"],
  },
  {
    icon: Users,
    title: "Customer lists",
    sheet: "Name, Email, Phone, City",
    prompts: ["Show customers with no email", "How many customers are in Lahore?", "Fix city typos"],
  },
  {
    icon: Truck,
    title: "Orders and deliveries",
    sheet: "Order, Customer, Total, Status",
    prompts: ["How many orders are still pending?", "Total sales by city", "Mark order 1042 as Shipped"],
  },
];

export function UseCases() {
  return (
    <section id="use-cases" aria-labelledby="use-cases-heading" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading
          id="use-cases-heading"
          eyebrow="Use cases"
          title="Made for the sheets that run a small business"
          description="If it has a header row and a few hundred rows of real work in it, you can ask it questions. These are typical starting points."
        />
        <ul className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-2">
          {CASES.map(({ icon: Icon, title, sheet, prompts }) => (
            <li key={title} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted/60 text-foreground">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold tracking-tight text-foreground">{title}</h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    <span className="sr-only">Typical columns: </span>
                    {sheet}
                  </p>
                </div>
              </div>
              <p className="mt-5 text-xs font-medium tracking-wide text-muted-foreground uppercase">Things you can ask</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {prompts.map((prompt) => (
                  <li
                    key={prompt}
                    className="rounded-full border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                  >
                    {prompt}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
