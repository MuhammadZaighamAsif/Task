import { MessageSquare, ShieldCheck, Upload, type LucideIcon } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";

const STEPS: readonly { icon: LucideIcon; tone: string; title: string; description: string; example: string }[] = [
  {
    icon: Upload,
    tone: "tone-blue",
    title: "Bring the sheet you already have",
    description: "Drop in an Excel or CSV file, or start from a sample. Columns and types are detected for you, with no setup.",
    example: "invoices.xlsx · column types detected",
  },
  {
    icon: MessageSquare,
    tone: "tone-green",
    title: "Ask, or describe a change",
    description: "Type it the way you would say it. Questions get one exact answer. Changes become a plan, not an edit.",
    example: "“Who owes me more than $500?”",
  },
  {
    icon: ShieldCheck,
    tone: "tone-violet",
    title: "Review, confirm, undo if needed",
    description: "See exactly which rows change and how. Nothing is saved until you confirm, and every change can be reversed.",
    example: "3 rows will change · Confirm · Undo",
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="sp-page scroll-mt-16 border-b border-border"
    >
      <div className="mx-auto w-full max-w-6xl sp-frame px-4 sm:px-6">
        <SectionHeading
          id="how-it-works-heading"
          eyebrow="How it works"
          title="From file to first answer in about a minute."
          tail="No migration, no formulas."
        />
        <ol className="mt-10 grid gap-4 md:mt-14 md:grid-cols-3 md:gap-6">
          {STEPS.map((step, index) => (
            <li key={step.title} className={`sp-tone ${step.tone} relative flex flex-col rounded-2xl border p-5 shadow-card sm:p-6`}>
              <div className="flex items-center gap-3">
                <span className="sp-tone-chip grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums">
                  {index + 1}
                </span>
                <step.icon className="sp-tone-text size-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-semibold tracking-tight text-foreground">{step.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-muted-foreground sm:text-sm">{step.description}</p>
              <p className="mt-auto pt-5">
                <span className="inline-block max-w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground">
                  {step.example}
                </span>
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
