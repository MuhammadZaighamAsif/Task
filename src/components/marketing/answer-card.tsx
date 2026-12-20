import { Check, FileSpreadsheet, Sparkles } from "lucide-react";

/** Made-up examples. Each answer says what was added up or counted, the way the real assistant does. */
const EXAMPLES = [
  {
    question: "What were total sales in Lahore last month?",
    answer: "$48,320.50",
    label: "Sum of Total where City is Lahore, in November",
    chips: ["Sum of Total", "City is Lahore", "312 rows"],
  },
  {
    question: "Which products have fewer than 10 left?",
    answer: "6 products",
    label: "Rows where Quantity is under 10",
    chips: ["Count of rows", "Quantity under 10", "6 of 148 rows"],
  },
  {
    question: "Who owes me more than $500?",
    answer: "3 customers",
    label: "Rows where Status is Unpaid and Amount is over 500",
    chips: ["Status is Unpaid", "Amount over 500", "3 of 7 rows"],
  },
] as const;

/**
 * The hero's proof: a question and its exact, labelled answer, cycling through three examples (5s each).
 * With reduced motion only the first example shows, still. One labelled image for assistive tech.
 */
export function AnswerCard() {
  const [first] = EXAMPLES;
  return (
    <div
      role="img"
      aria-label={`Example: asked "${first.question}", SheetPilot answers ${first.answer} and shows how it was calculated: ${first.label}.`}
      className="relative rounded-2xl border border-border bg-card p-4 shadow-float select-none sm:p-5"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
          <FileSpreadsheet className="size-4 shrink-0 text-primary" />
          <span className="truncate">sales-2026.xlsx</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
          <Sparkles className="size-3" />
          Assistant
        </span>
      </div>

      <div className="grid pt-4">
        {EXAMPLES.map((example, index) => (
          <div key={example.question} className={`sp-slide sp-slide-${index + 1} col-start-1 row-start-1`}>
            <p className="ml-auto w-fit max-w-[92%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm leading-snug text-primary-foreground">
              {example.question}
            </p>
            <div className="mt-3 rounded-2xl rounded-bl-md border border-border bg-background p-4">
              <p className="text-4xl font-semibold tracking-tight text-foreground tabular-nums sm:text-[2.75rem]">{example.answer}</p>
              <p className="mt-1.5 text-sm text-muted-foreground">{example.label}</p>
              <p className="mt-4 text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase">
                How it was calculated
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {example.chips.map((chip) => (
                  <li
                    key={chip}
                    className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs font-medium text-foreground"
                  >
                    {chip}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Check className="size-3.5 shrink-0 text-primary" />
          Calculated by code from your rows
        </span>
        <span className="flex gap-1.5" aria-hidden="true">
          {EXAMPLES.map((example, index) => (
            <span key={example.question} className={`sp-dot sp-dot-${index + 1} h-1.5 w-1.5 rounded-full bg-border`} />
          ))}
        </span>
      </div>
    </div>
  );
}
