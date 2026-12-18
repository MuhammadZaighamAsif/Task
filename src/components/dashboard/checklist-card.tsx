import Link from "next/link";
import { ArrowRight, Check, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { isAllSet, nextStep, type Checklist, type ChecklistItem } from "./checklist";

const rowFocus = "outline-none focus-visible:ring-2 focus-visible:ring-ring/60";

export function ChecklistCard({ checklist }: { checklist: Checklist }) {
  const { items, completed, total } = checklist;
  const next = nextStep(checklist);

  if (isAllSet(checklist)) {
    const upgrade = items.find((item) => item.id === "upgrade" && !item.done);
    return (
      <Card size="sm">
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
              <Check aria-hidden="true" className="size-4" strokeWidth={3} />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">You&apos;re all set</p>
              <p className="text-xs text-muted-foreground">You&apos;ve finished the getting started steps.</p>
            </div>
          </div>
          {upgrade ? (
            <Link
              href={upgrade.href}
              className={cn(
                "inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-sm font-medium text-primary hover:underline sm:min-h-9",
                rowFocus,
              )}
            >
              {upgrade.title}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Getting started</CardTitle>
        <CardDescription className="tabular-nums">
          {completed} of {total} complete
        </CardDescription>
        <Progress
          value={Math.round((completed / total) * 100)}
          aria-label="Getting started progress"
          className="mt-2 [&_[data-slot=progress-track]]:h-1.5"
        />
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-1.5">
          {items.map((item) => (
            <li key={item.id}>
              <StepRow item={item} isNext={item.id === next?.id} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function StepMark({ done }: { done: boolean }) {
  return (
    <span
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full border",
        done ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
      )}
    >
      {done ? <Check aria-hidden="true" className="size-3.5" strokeWidth={3} /> : null}
      <span className="sr-only">{done ? "Done:" : "To do:"}</span>
    </span>
  );
}

function StepRow({ item, isNext }: { item: ChecklistItem; isNext: boolean }) {
  if (item.done) {
    return (
      <div className="flex min-h-14 items-center gap-3 rounded-lg px-3 py-2">
        <StepMark done />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted-foreground line-through decoration-muted-foreground/50">{item.title}</p>
        </div>
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      className={cn(
        "group flex min-h-14 items-center gap-3 rounded-lg px-3 py-2.5 transition-colors",
        rowFocus,
        isNext
          ? "bg-primary/5 ring-1 ring-primary/40 hover:bg-primary/10"
          : "hover:bg-muted focus-visible:bg-muted",
      )}
    >
      <StepMark done={false} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-foreground">
          {item.title}
          {isNext ? <Badge>Next step</Badge> : null}
          {item.optional ? <Badge variant="outline">Optional</Badge> : null}
        </p>
        <p className="text-xs text-muted-foreground">{item.description}</p>
      </div>
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}
