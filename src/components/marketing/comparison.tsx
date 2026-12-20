import { Check } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

type Row = {
  criterion: string;
  byHand: string;
  chatbot: string;
  product: string;
};

// Plain statements about categories of tool, not about any named product.
const ROWS: readonly Row[] = [
  {
    criterion: "Exact totals and counts",
    byHand: "Yes, when the formula and the range are right.",
    chatbot: "Not guaranteed. A language model can estimate or miscalculate.",
    product: "Calculated by code from your rows, with the columns and filters shown.",
  },
  {
    criterion: "Changing many rows at once",
    byHand: "Filter, copy and paste by hand.",
    chatbot: "Usually gives you steps or text to apply yourself.",
    product: "Describe it in plain English and approve the result.",
  },
  {
    criterion: "Seeing the change before it happens",
    byHand: "You see it after you make it.",
    chatbot: "It is not connected to your file, so there is nothing to preview.",
    product: "A before-and-after preview of every affected row.",
  },
  {
    criterion: "Undoing a mistake",
    byHand: "Ctrl+Z, until the file is closed.",
    chatbot: "Not applicable: your file is never touched.",
    product: "Every edit and assistant change is logged and can be undone in one click.",
  },
  {
    criterion: "Who can see your data",
    byHand: "Anyone who has the file.",
    chatbot: "You paste it in, so it depends on that service's settings.",
    product: "Only your account can read it. The AI sees column names and a small sample.",
  },
];

export function Comparison() {
  return (
    <section id="why" aria-labelledby="why-heading" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <SectionHeading
          id="why-heading"
          eyebrow="Why not just"
          title="Three ways to get answers from a spreadsheet"
          description="Each approach has its place. Here is how they compare when your spreadsheet is how you run the business."
        />

        {/* Table from md up. */}
        <div className="mt-10 hidden overflow-hidden rounded-2xl border border-border bg-card md:block">
          <table className="w-full table-fixed border-collapse text-left text-sm">
            <caption className="sr-only">Comparison of doing it by hand, using a general-purpose chatbot and using {siteConfig.name}</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="w-[22%] px-5 py-4 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  What you need
                </th>
                <th scope="col" className="px-5 py-4 font-semibold text-foreground">
                  By hand in a spreadsheet
                </th>
                <th scope="col" className="px-5 py-4 font-semibold text-foreground">
                  Pasting into a general chatbot
                </th>
                <th scope="col" className="bg-primary/5 px-5 py-4 font-semibold text-foreground">
                  {siteConfig.name}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ROWS.map((row) => (
                <tr key={row.criterion} className="align-top">
                  <th scope="row" className="px-5 py-4 font-medium text-foreground">
                    {row.criterion}
                  </th>
                  <td className="px-5 py-4 leading-relaxed text-muted-foreground">{row.byHand}</td>
                  <td className="px-5 py-4 leading-relaxed text-muted-foreground">{row.chatbot}</td>
                  <td className="bg-primary/5 px-5 py-4 leading-relaxed text-foreground">
                    <span className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary dark:text-chart-1" aria-hidden="true" />
                      <span>{row.product}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* One card per need on phones, so nothing is squeezed or scrolls sideways. */}
        <ul className="mt-8 grid gap-4 md:hidden">
          {ROWS.map((row) => (
            <li key={row.criterion} className="rounded-xl border border-border bg-card p-4">
              <h3 className="text-base font-semibold text-foreground">{row.criterion}</h3>
              <dl className="mt-3 space-y-3 text-base">
                <Answer term="By hand" value={row.byHand} />
                <Answer term="General chatbot" value={row.chatbot} />
                <Answer term={siteConfig.name} value={row.product} highlight />
              </dl>
            </li>
          ))}
        </ul>
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-muted-foreground">
          General-purpose chatbots vary. This describes the usual case of pasting data into a chat window.
        </p>
      </div>
    </section>
  );
}

function Answer({ term, value, highlight = false }: { term: string; value: string; highlight?: boolean }) {
  return (
    <div className={cn("rounded-lg px-3 py-2", highlight ? "bg-primary/5 ring-1 ring-primary/20" : "")}>
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{term}</dt>
      <dd className={cn("mt-0.5 leading-relaxed", highlight ? "text-foreground" : "text-muted-foreground")}>{value}</dd>
    </div>
  );
}
