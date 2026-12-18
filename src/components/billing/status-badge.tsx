import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/billing/view-models";

const TONE_CLASSES: Record<Tone, string> = {
  success: "bg-primary/10 text-primary ring-primary/20",
  warning: "bg-muted text-foreground ring-border",
  danger: "bg-destructive/10 text-destructive ring-destructive/20",
  neutral: "bg-muted text-muted-foreground ring-border",
};

const DOT_CLASSES: Record<Tone, string> = {
  success: "bg-primary",
  warning: "bg-foreground/60",
  danger: "bg-destructive",
  neutral: "bg-muted-foreground/60",
};

/** Small status pill with a leading dot, used for subscription and invoice states. */
export function StatusBadge({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        TONE_CLASSES[tone],
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 rounded-full", DOT_CLASSES[tone])} />
      {children}
    </span>
  );
}
