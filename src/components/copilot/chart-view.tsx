"use client";

import { useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/utils";
import { formatCompact, niceAxis, type ChartPoint, type ChartSpec } from "./chart-data";

/**
 * Pure CSS/SVG charts. The numbers come from the engine (see chart-data.ts); colours are the theme's chart
 * variables, so the charts follow light and dark mode. Hovering (or tapping) a bar, column, point or slice
 * highlights it, dims the rest and shows its value in a tooltip. The summary is the accessible name and the
 * table view next to the chart holds every value.
 */

const SERIES_COLOR = "var(--chart-1)";
const OTHER_COLOR = "var(--chart-4)";
/**
 * One clearly different hue per slice, at a lightness that reads on both the light and the dark theme. The order
 * keeps neighbouring slices far apart on the colour wheel, so a slice is never confused with the one next to it.
 */
const DONUT_COLORS = [
  "oklch(0.58 0.2 277)",
  "oklch(0.76 0.16 75)",
  "oklch(0.68 0.13 195)",
  "oklch(0.65 0.2 355)",
  "oklch(0.7 0.17 145)",
  "oklch(0.64 0.17 245)",
  "oklch(0.68 0.19 40)",
  "oklch(0.6 0.19 315)",
];

export type ChartSize = "small" | "large";

type Hover = { index: number; x: number; y: number; width: number } | null;

/** Which mark the pointer is on, and where, relative to the chart's box (for the tooltip). */
function useHover() {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover>(null);
  const at = (index: number) => (event: PointerEvent) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({ index, x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width });
  };
  return { box, hover, at, clear: () => setHover(null) };
}

type Handlers = { hover: Hover; at: (index: number) => (event: PointerEvent) => void };

function percent(value: number, total: number): string {
  const share = (value / total) * 100;
  return `${share.toFixed(share < 10 ? 1 : 0)}%`;
}

function Tooltip({ spec, hover }: { spec: ChartSpec; hover: Hover }) {
  const point = hover ? spec.points[hover.index] : undefined;
  if (!hover || !point) return null;
  const flip = hover.x > hover.width * 0.6;
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-20 min-w-28 max-w-56 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md"
      style={{ left: hover.x, top: Math.max(hover.y, 64), transform: `translate(${flip ? "calc(-100% - 12px)" : "12px"}, -110%)` }}
    >
      <p className="truncate text-muted-foreground">{point.full}</p>
      <p className="text-sm font-semibold tabular-nums">{point.text}</p>
      {spec.additive && spec.total > 0 ? <p className="text-muted-foreground tabular-nums">{percent(point.value, spec.total)} of total</p> : null}
    </div>
  );
}

/* --------------------------------- Bars --------------------------------- */

function Bars({ spec, size, hover, at }: Handlers & { spec: ChartSpec; size: ChartSize }) {
  const scale = spec.max > 0 ? spec.max : 1;
  const large = size === "large";
  return (
    <ul className={cn("flex flex-col", large ? "gap-2.5" : "gap-1.5")}>
      {spec.points.map((point, i) => {
        // A tiny value still gets a visible sliver; zero stays empty.
        const width = point.value <= 0 ? 0 : Math.max(1.5, (point.value / scale) * 100);
        const active = hover?.index === i;
        const dim = hover !== null && !active;
        return (
          <li
            key={`${point.label}-${i}`}
            onPointerEnter={at(i)}
            onPointerMove={at(i)}
            className={cn(
              "-mx-1 grid items-center gap-2 rounded-md px-1 py-0.5 transition-[opacity,background-color] duration-100 motion-reduce:transition-none",
              large ? "grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto] text-sm" : "grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] text-[0.8rem]",
              active && "bg-muted",
              dim && "opacity-45",
            )}
          >
            <span className="truncate font-medium text-foreground" title={point.full}>
              {point.label}
            </span>
            <span className={cn("rounded-r-[4px] bg-muted", large ? "h-6" : "h-4.5")} aria-hidden>
              <span
                className="block h-full rounded-r-[4px] motion-safe:transition-[width] motion-safe:duration-300 motion-reduce:transition-none"
                style={{ width: `${width}%`, backgroundColor: point.other ? OTHER_COLOR : SERIES_COLOR }}
              />
            </span>
            <span className="min-w-[3.5ch] text-right font-medium text-foreground tabular-nums">{point.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------------- Columns, line and area (axes) ---------------------- */

const DIMS = {
  small: { W: 320, H: 190, margin: { left: 44, right: 10, top: 18, bottom: 40 }, font: 11, column: 30, ticks: 3 },
  large: { W: 760, H: 400, margin: { left: 60, right: 16, top: 26, bottom: 52 }, font: 13, column: 56, ticks: 5 },
} as const;

/**
 * Which labels to print under the axis. Every label is kept when they all fit side by side; otherwise every
 * n-th one is kept, with n chosen from the longest label's width so that two printed labels never touch.
 */
function labelIndexes(labels: string[], slot: number, font: number): number[] {
  const count = labels.length;
  const longest = labels.reduce((max, text) => Math.max(max, text.length), 1);
  const needed = longest * font * 0.62 + font * 1.8; // estimated width of the longest label, plus a gap
  const step = Math.max(1, Math.ceil(needed / slot));
  if (step === 1) return Array.from({ length: count }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < count; i += step) out.push(i);
  const last = count - 1;
  if ((last - out[out.length - 1]) * slot >= needed) out.push(last);
  return out;
}

function columnPath(x: number, width: number, top: number, base: number): string {
  const height = base - top;
  const r = Math.min(3, height, width / 2);
  return `M${x},${base} V${top + r} a${r},${r} 0 0 1 ${r},${-r} H${x + width - r} a${r},${r} 0 0 1 ${r},${r} V${base} Z`;
}

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Up to two lines of at most `max` characters each, broken at a space where there is one. */
function wrapLabel(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const cut = text.lastIndexOf(" ", max);
  if (cut > 2) return [text.slice(0, cut), shorten(text.slice(cut + 1), max)];
  // One long word is cut with an ellipsis, never in the middle of the word onto a second line.
  return [shorten(text, max)];
}

/** Keeps a number readable where it sits on top of a line or a neighbouring column. */
const HALO = { paintOrder: "stroke", strokeWidth: 3, strokeLinejoin: "round" } as const;

function Series({ spec, size, hover, at }: Handlers & { spec: ChartSpec; size: ChartSize }) {
  const { points } = spec;
  const d = DIMS[size];
  const large = size === "large";
  const { W, H, margin: m, font } = d;
  const { top, ticks } = niceAxis(spec.max, d.ticks);
  const plotW = W - m.left - m.right;
  const plotH = H - m.top - m.bottom;
  const base = m.top + plotH;
  const y = (v: number) => m.top + plotH * (1 - v / top);
  const slot = plotW / points.length;
  const cx = (i: number) => m.left + slot * (i + 0.5);
  const peak = points.reduce((best, p, i) => (p.value > points[best].value ? i : best), 0);
  const labelEvery = points.length <= (large ? 12 : 6);
  const active = hover?.index ?? null;
  const line = points.map((p, i) => `${cx(i)},${y(p.value)}`).join(" ");
  const categorical = !spec.temporal;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden focusable="false">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={m.left} x2={W - m.right} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
          <text x={m.left - 8} y={y(t) + font * 0.35} textAnchor="end" className="fill-foreground/70" fontSize={font}>
            {formatCompact(t)}
          </text>
        </g>
      ))}

      {spec.kind === "columns" ? (
        points.map((p, i) => {
          const bw = Math.min(d.column, slot * 0.64);
          const x = cx(i) - bw / 2;
          return (
            <g key={`${p.label}-${i}`} opacity={active !== null && active !== i ? 0.4 : 1} className="transition-opacity duration-100 motion-reduce:transition-none">
              {p.value > 0 ? <path d={columnPath(x, bw, y(p.value), base)} fill={p.other ? OTHER_COLOR : SERIES_COLOR} /> : null}
              {active === i || (active === null && (labelEvery || i === peak)) ? (
                <text x={cx(i)} y={y(p.value) - 5} textAnchor="middle" className="fill-foreground stroke-background" fontSize={font} fontWeight={600} {...HALO}>
                  {formatCompact(p.value)}
                </text>
              ) : null}
            </g>
          );
        })
      ) : (
        <>
          {spec.kind === "area" ? (
            <polygon points={`${cx(0)},${base} ${line} ${cx(points.length - 1)},${base}`} fill={SERIES_COLOR} opacity={0.16} />
          ) : null}
          <polyline points={line} fill="none" stroke={SERIES_COLOR} strokeWidth={large ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
          {active !== null ? <line x1={cx(active)} x2={cx(active)} y1={m.top} y2={base} className="stroke-foreground/25" strokeWidth={1} strokeDasharray="3 3" /> : null}
          {(active !== null ? [active] : [points.length - 1, ...(peak === points.length - 1 ? [] : [peak])]).map((i) => (
            <g key={i}>
              <circle cx={cx(i)} cy={y(points[i].value)} r={active === i ? (large ? 6 : 5) : large ? 5 : 4} fill={SERIES_COLOR} className="stroke-background" strokeWidth={2} />
              <text
                x={cx(i)}
                y={y(points[i].value) - (large ? 11 : 8)}
                textAnchor={i === points.length - 1 && active === null ? "end" : "middle"}
                className="fill-foreground stroke-background"
                fontSize={font}
                fontWeight={600}
                {...HALO}
              >
                {formatCompact(points[i].value)}
              </text>
            </g>
          ))}
        </>
      )}

      {/* One invisible, full-height target per point, so the whole column of the chart reacts. */}
      {points.map((p, i) => (
        <rect key={`hit-${p.label}-${i}`} x={cx(i) - slot / 2} y={m.top} width={slot} height={plotH} fill="transparent" onPointerEnter={at(i)} onPointerMove={at(i)} />
      ))}

      {labelIndexes(categorical ? points.map((p) => wrapLabel(p.label, 11)[0]) : points.map((p) => p.label), slot, font).map((i) => {
        const x = cx(i);
        const edge = large ? 40 : 30;
        const anchor = x < m.left + edge ? "start" : x > W - m.right - edge ? "end" : "middle";
        const reach = Math.max(4, Math.floor((slot * 1.15) / (font * 0.58)));
        const lines = categorical ? wrapLabel(points[i].label, Math.min(reach, large ? 16 : 11)) : [points[i].label];
        return (
          <text
            key={i}
            x={anchor === "start" ? m.left : anchor === "end" ? W - m.right : x}
            y={base + font + 8}
            textAnchor={anchor}
            className={active === i ? "fill-foreground" : "fill-foreground/70"}
            fontSize={font}
            fontWeight={active === i ? 700 : 500}
          >
            {lines.map((line, n) => (
              <tspan key={n} x={anchor === "start" ? m.left : anchor === "end" ? W - m.right : x} dy={n === 0 ? 0 : font + 2}>
                {line}
              </tspan>
            ))}
          </text>
        );
      })}
    </svg>
  );
}

/* --------------------------------- Donut --------------------------------- */

function colorOf(point: ChartPoint, index: number): string {
  return point.other ? OTHER_COLOR : DONUT_COLORS[index % DONUT_COLORS.length];
}

function Donut({ spec, size, hover, at }: Handlers & { spec: ChartSpec; size: ChartSize }) {
  const large = size === "large";
  const radius = large ? 96 : 66;
  const stroke = large ? 40 : 26;
  const pad = 8;
  const dim = (radius + stroke / 2 + pad) * 2;
  const mid = dim / 2;
  const circumference = 2 * Math.PI * radius;
  const total = spec.total > 0 ? spec.total : spec.points.reduce((sum, p) => sum + p.value, 0);
  const active = hover?.index ?? null;
  const shown = active !== null ? spec.points[active] : null;

  const arcs = spec.points.map((p, i) => {
    const before = spec.points.slice(0, i).reduce((sum, q) => sum + q.value, 0);
    const length = (p.value / total) * circumference;
    return { i, length: Math.max(0, length - 1.5), offset: (before / total) * circumference };
  });

  return (
    <div className={cn("flex items-center gap-4", large ? "flex-wrap justify-center sm:flex-nowrap" : "flex-wrap justify-center")}>
      <svg viewBox={`0 0 ${dim} ${dim}`} className={cn("block shrink-0", large ? "w-60 sm:w-72" : "w-40")} aria-hidden focusable="false">
        <circle cx={mid} cy={mid} r={radius} fill="none" className="stroke-muted/50" strokeWidth={stroke} />
        {arcs.map(({ i, length, offset: start }) => (
          <circle
            key={i}
            cx={mid}
            cy={mid}
            r={radius}
            fill="none"
            stroke={colorOf(spec.points[i], i)}
            strokeWidth={active === i ? stroke + 6 : stroke}
            strokeDasharray={`${length} ${circumference - length}`}
            strokeDashoffset={-start}
            transform={`rotate(-90 ${mid} ${mid})`}
            opacity={active !== null && active !== i ? 0.35 : 1}
            className="transition-[opacity,stroke-width] duration-100 motion-reduce:transition-none"
            onPointerEnter={at(i)}
            onPointerMove={at(i)}
          />
        ))}
        <text x={mid} y={mid - 2} textAnchor="middle" className="fill-foreground" fontSize={large ? 22 : 15} fontWeight={600}>
          {shown ? shown.text : (spec.totalText ?? "")}
        </text>
        <text x={mid} y={mid + (large ? 20 : 14)} textAnchor="middle" className="fill-foreground/70" fontSize={large ? 13 : 11}>
          {shown ? `${percent(shown.value, total)} · ${shorten(shown.label, 14)}` : "Total"}
        </text>
      </svg>
      <ul className={cn("flex min-w-0 flex-1 flex-col gap-1", large ? "min-w-44 text-sm" : "min-w-36 text-[0.8rem]")}>
        {spec.points.map((p, i) => (
          <li
            key={`${p.label}-${i}`}
            onPointerEnter={at(i)}
            onPointerMove={at(i)}
            className={cn(
              "-mx-1 flex items-center gap-2 rounded-md px-1 py-0.5 transition-[opacity,background-color] duration-100 motion-reduce:transition-none",
              active === i && "bg-muted",
              active !== null && active !== i && "opacity-45",
            )}
          >
            <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: colorOf(p, i) }} aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium" title={p.full}>
              {p.label}
            </span>
            <span className="font-medium tabular-nums">{p.text}</span>
            <span className="w-10 text-right text-foreground/70 tabular-nums">{percent(p.value, total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------- Chart --------------------------------- */

export function ChartView({ spec, size = "small", showTitle = true }: { spec: ChartSpec; size?: ChartSize; showTitle?: boolean }) {
  const { box, hover, at, clear } = useHover();
  const handlers = { hover, at };
  const body =
    spec.kind === "bars" ? (
      <Bars spec={spec} size={size} {...handlers} />
    ) : spec.kind === "donut" ? (
      <Donut spec={spec} size={size} {...handlers} />
    ) : spec.points.length > 0 ? (
      <Series spec={spec} size={size} {...handlers} />
    ) : null;

  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2">
      {showTitle ? <figcaption className="text-xs font-medium text-muted-foreground">{spec.title}</figcaption> : null}
      <div
        ref={box}
        role="img"
        aria-label={spec.summary}
        className="relative min-w-0"
        // A mouse leaves when it moves away; a finger stays on the last tapped mark until it taps elsewhere.
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch") clear();
        }}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) clear();
        }}
      >
        {body}
        <Tooltip spec={spec} hover={hover} />
      </div>
      {spec.note ? <p className="text-xs text-muted-foreground">{spec.note}</p> : null}
    </figure>
  );
}
