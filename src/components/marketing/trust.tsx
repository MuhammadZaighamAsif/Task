import { Calculator, Eye, History, Lock, type LucideIcon } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";

const POINTS: readonly { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: Eye,
    title: "Preview before every change",
    description:
      "You see which rows will change and how, before and after. Nothing is saved until you click Confirm.",
  },
  {
    icon: History,
    title: "One-click undo",
    description: "Every edit, yours or the assistant's, is recorded in a history log and can be undone. Importing a file or deleting a whole spreadsheet cannot be undone from the log.",
  },
  {
    icon: Calculator,
    title: "Numbers computed by code",
    description:
      "The AI never does the arithmetic. It plans the question and our code calculates the answer from your rows.",
  },
  {
    icon: Lock,
    title: "Private to your account",
    description:
      "Row-level security in the database means only your account can read your sheets. The AI sees column names and a small sample, never the whole file.",
  },
];

const PIPELINE = ["You ask", "The AI writes a plan", "Code checks and calculates", "You review the result"] as const;

export function Trust() {
  return (
    <section id="control" aria-labelledby="trust-heading" className="dark relative isolate scroll-mt-16 overflow-hidden border-b border-border bg-background text-foreground">
      {/* This band is always dark, whatever the site theme, to break up the page. */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 -z-10 size-[40rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <div className="mx-auto w-full max-w-6xl sp-frame px-4 sm:px-6">
        <SectionHeading
          id="trust-heading"
          eyebrow="You stay in control"
          title="Safe with your real data."
          tail="Nothing changes until you confirm."
        />

        <ol
          aria-label="How a question is answered"
          className="mx-auto mt-10 grid max-w-4xl gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          {PIPELINE.map((step, index) => (
            <li
              key={step}
              className="flex items-center gap-3 rounded-xl border border-border bg-card/70 px-4 py-3 backdrop-blur text-sm font-medium text-foreground"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <ul className="mt-6 grid gap-4 sm:gap-6 md:grid-cols-2">
          {POINTS.map(({ icon: Icon, title, description }) => (
            <li key={title} className="sp-reveal flex gap-4 rounded-2xl border border-border bg-card/70 p-5 backdrop-blur sm:p-6">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/25">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-foreground">{title}</h3>
                <p className="mt-1.5 text-base leading-relaxed text-muted-foreground sm:text-sm">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
