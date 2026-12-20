import { Package, Receipt, Truck, Users, type LucideIcon } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";

const CASES: readonly {
  icon: LucideIcon;
  tone: string;
  title: string;
  sheet: string;
  prompts: readonly string[];
}[] = [
  {
    icon: Receipt,
    tone: "tone-blue",
    title: "Invoices and payments",
    sheet: "Customer, Amount, Due date, Status",
    prompts: ["How much is still unpaid?", "Mark Hanif Traders as Paid", "Total unpaid by customer"],
  },
  {
    icon: Package,
    tone: "tone-amber",
    title: "Inventory and stock",
    sheet: "SKU, Product, Quantity, Reorder level",
    prompts: ["Which SKUs have fewer than 10 left?", "Set Reorder level to 20 for cables", "Find duplicate SKUs"],
  },
  {
    icon: Users,
    tone: "tone-violet",
    title: "Customer lists",
    sheet: "Name, Email, Phone, City",
    prompts: ["Show customers with no email", "How many customers are in Lahore?", "Fix city typos"],
  },
  {
    icon: Truck,
    tone: "tone-green",
    title: "Orders and deliveries",
    sheet: "Order, Customer, Total, Status",
    prompts: ["How many orders are still pending?", "Total sales by city", "Mark order 1042 as Shipped"],
  },
];

export function UseCases() {
  return (
    <section id="use-cases" aria-labelledby="use-cases-heading" className="sp-page scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-6xl sp-frame px-4 sm:px-6">
        <SectionHeading
          id="use-cases-heading"
          eyebrow="Use cases"
          title="Made for small-business sheets."
          tail="Invoices, stock, customers, orders."
        />
        <ul className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-2">
          {CASES.map(({ icon: Icon, tone, title, sheet, prompts }) => (
            <li key={title} className={`sp-tone ${tone} rounded-2xl border p-5 shadow-card sm:p-6`}>
              <div className="flex items-start gap-3">
                <span className="sp-tone-chip grid size-10 shrink-0 place-items-center rounded-lg">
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
