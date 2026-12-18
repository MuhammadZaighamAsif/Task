/**
 * The sample spreadsheets offered in the UI. The ids match `SAMPLE_DATASETS` in
 * `@/lib/data/samples` (server side); only display text lives here so the
 * sample rows never reach the browser bundle.
 */
export type SampleOption = {
  id: string;
  name: string;
  description: string;
  /** lucide-react icon name resolved in `sample-cards.tsx`. */
  icon: "Users" | "Package" | "Receipt";
};

export const SAMPLE_OPTIONS: readonly SampleOption[] = [
  {
    id: "customers",
    name: "Customers & invoices",
    description: "About 55 customers with plans, amounts, due dates and payment status. A few messy rows to clean up.",
    icon: "Users",
  },
  {
    id: "inventory",
    name: "Inventory",
    description: "About 40 products with stock levels, reorder points, prices and suppliers.",
    icon: "Package",
  },
  {
    id: "expenses",
    name: "Monthly expenses",
    description: "30 expenses with vendors, categories, who paid and whether there is a receipt.",
    icon: "Receipt",
  },
];
