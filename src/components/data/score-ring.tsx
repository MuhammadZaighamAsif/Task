import { cn } from "@/lib/utils";
import { clampScore, scoreTone } from "./health-model";

/** The 0-100 data health score as a ring: `lg` for the public report, `sm` inside the sheet panel. */
export function ScoreRing({ score, size = "sm" }: { score: number; size?: "sm" | "lg" }) {
  const value = clampScore(score);
  const tone = scoreTone(value);
  const large = size === "lg";
  const box = large ? 100 : 64;
  const center = box / 2;
  const radius = large ? 44 : 26;
  const stroke = large ? 8 : 6;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      role="img"
      aria-label={`Health score ${value} out of 100`}
      className={cn(
        "relative grid shrink-0 place-items-center",
        large ? "size-28" : "size-16",
        tone === "good" ? "text-primary" : tone === "fair" ? "text-foreground" : "text-destructive",
      )}
    >
      <svg viewBox={`0 0 ${box} ${box}`} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={center} cy={center} r={radius} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          className={large ? "motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700" : undefined}
        />
      </svg>
      {large ? (
        <span className="flex flex-col items-center leading-none">
          <span className="text-3xl font-semibold tabular-nums">{value}</span>
          <span className="mt-1 text-xs text-muted-foreground">out of 100</span>
        </span>
      ) : (
        <span className="text-lg font-semibold tabular-nums">{value}</span>
      )}
    </div>
  );
}
