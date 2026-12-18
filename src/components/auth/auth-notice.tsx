import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "error" | "success" | "info";

const TONES: Record<Tone, { box: string; icon: typeof Info }> = {
  error: { box: "border-destructive/30 bg-destructive/10 text-foreground", icon: AlertCircle },
  success: { box: "border-border bg-muted/60 text-foreground", icon: CheckCircle2 },
  info: { box: "border-border bg-muted/60 text-foreground", icon: Info },
};

/** Inline message box. Errors are announced (role="alert"); the rest are polite status. */
export function AuthNotice({ tone = "info", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const { box, icon: Icon } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-2.5 rounded-lg border p-3 text-sm", box, className)}
    >
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", tone === "error" ? "text-destructive" : "text-muted-foreground")}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
