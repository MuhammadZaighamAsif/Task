import Link from "next/link";
import { ArrowUpRight, Crown, FileUp, Sparkles, Stethoscope, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { UsageNudge } from "@/components/paywall/usage-nudge";
import { USAGE_LABELS, type Plan, type UsageKind } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { formatDate, usagePercent } from "./format";
import { InfoPopover } from "./info-popover";
import { LimitNote } from "./limit-note";

/** Display order of the metered usage kinds. */
export const USAGE_KINDS: readonly UsageKind[] = ["npc_message", "generation", "regeneration"];

/** One plain sentence on what counts toward each limit. */
export const USAGE_EXPLANATIONS: Record<UsageKind, string> = {
  npc_message: "Counts each message you send to the AI assistant. Your count starts again every day at midnight UTC.",
  generation: "Counts each time you run a data health check on a spreadsheet. Your count starts again every day at midnight UTC.",
  regeneration: "Counts each Excel or CSV file you upload. Samples don't count. Your count starts again every day at midnight UTC.",
};

const USAGE_ICONS: Record<UsageKind, LucideIcon> = { npc_message: Sparkles, generation: Stethoscope, regeneration: FileUp };

function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
      <Icon aria-hidden="true" className="size-4" />
    </span>
  );
}

export type UsageToday = Record<UsageKind, { used: number; max: number }>;

export function StatCards({
  plan,
  planRenewsAt,
  usage,
}: {
  plan: Plan;
  planRenewsAt: string | null;
  usage: UsageToday;
}) {
  return (
    <div className="flex flex-col gap-3">
      <section aria-label="Plan and usage today" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PlanCard plan={plan} planRenewsAt={planRenewsAt} />
        {USAGE_KINDS.map((kind) => (
          <UsageCard key={kind} kind={kind} plan={plan} used={usage[kind].used} max={usage[kind].max} />
        ))}
      </section>
      <UsageNudge plan={plan} used={usage.npc_message.used} max={usage.npc_message.max} />
    </div>
  );
}

function PlanCard({ plan, planRenewsAt }: { plan: Plan; planRenewsAt: string | null }) {
  const renews = formatDate(planRenewsAt);
  return (
    <Card className="transition-[box-shadow,transform] duration-200 motion-reduce:transition-none motion-safe:hover:-translate-y-px hover:shadow-card">
      <CardContent className="flex h-full flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IconTile icon={Crown} />
            <p className="text-sm font-medium text-muted-foreground">Current plan</p>
          </div>
          <Link
            href="/dashboard/billing"
            className="inline-flex min-h-11 items-center gap-0.5 rounded px-1 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60 sm:-my-3 sm:min-h-9 sm:text-xs"
          >
            Manage
            <ArrowUpRight aria-hidden="true" className="size-3" />
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-2xl font-semibold tracking-tight text-foreground">{plan === "pro" ? "Pro" : "Free"}</p>
          <Badge variant={plan === "pro" ? "default" : "secondary"}>{plan === "pro" ? "Active" : "Starter"}</Badge>
        </div>
        <p className="mt-auto text-xs text-muted-foreground">
          {plan === "pro" ? (renews ? `Renews on ${renews}` : "Your subscription is active") : "Upgrade for higher daily limits"}
        </p>
      </CardContent>
    </Card>
  );
}

function UsageCard({ kind, plan, used, max }: { kind: UsageKind; plan: Plan; used: number; max: number }) {
  const percent = usagePercent(used, max);
  const atLimit = max > 0 && used >= max;
  const label = USAGE_LABELS[kind];
  return (
    <Card className="transition-[box-shadow,transform] duration-200 motion-reduce:transition-none motion-safe:hover:-translate-y-px hover:shadow-card">
      <CardContent className="flex h-full flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <IconTile icon={USAGE_ICONS[kind]} />
            <p className="truncate text-sm font-medium text-muted-foreground">{label}</p>
          </div>
          <InfoPopover label={`What counts as ${label}`}>{USAGE_EXPLANATIONS[kind]}</InfoPopover>
        </div>
        <p className="flex flex-wrap items-baseline gap-x-1 tabular-nums">
          <span className="text-2xl font-semibold tracking-tight text-foreground">{used.toLocaleString("en-US")}</span>
          <span className="text-sm text-muted-foreground">of {max.toLocaleString("en-US")} used today</span>
        </p>
        <Progress
          value={percent}
          aria-label={`${label} used today`}
          aria-valuetext={`${used} of ${max} used today${atLimit ? ", limit reached" : ""}`}
          className={cn(
            "[&_[data-slot=progress-track]]:h-1.5",
            atLimit && "[&_[data-slot=progress-indicator]]:bg-destructive",
          )}
        />
        <LimitNote atLimit={atLimit} plan={plan} />
      </CardContent>
    </Card>
  );
}
