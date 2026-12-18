import { formatCompact, niceCeil, type ChartPoint, type ChartSpec } from "./chart-data";

/**
 * Pure CSS/SVG charts for the assistant panel. The numbers come from the
 * engine (see chart-data.ts); colours are the theme's chart variables, so the
 * charts follow light and dark mode. The summary is the accessible name and the
 * table view next to it holds every value.
 */

const SERIES_COLOR = "var(--chart-1)";
const OTHER_COLOR = "var(--chart-4)";

function Bars({ spec }: { spec: ChartSpec }) {
  const scale = spec.max > 0 ? spec.max : 1;
  return (
    <ul className="flex flex-col gap-1.5">
      {spec.points.map((point, i) => {
        // A tiny value still gets a visible sliver; zero stays empty.
        const width = point.value <= 0 ? 0 : Math.max(1.5, (point.value / scale) * 100);
        return (
          <li key={`${point.label}-${i}`} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] items-center gap-2 text-xs">
            <span className="truncate text-foreground" title={point.full}>
              {point.label}
            </span>
            <span className="h-4 rounded-r-[4px] bg-muted/60" aria-hidden>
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

const W = 320;
const H = 176;
const MARGIN = { left: 40, right: 8, top: 16, bottom: 26 };

function labelIndexes(count: number): number[] {
  if (count <= 6) return Array.from({ length: count }, (_, i) => i);
  const step = Math.ceil((count - 1) / 4);
  const out: number[] = [];
  for (let i = 0; i < count; i += step) out.push(i);
  const last = count - 1;
  if (last - out[out.length - 1] >= step * 0.6) out.push(last);
  return out;
}

function columnPath(x: number, width: number, top: number, base: number): string {
  const height = base - top;
  const r = Math.min(3, height, width / 2);
  return `M${x},${base} V${top + r} a${r},${r} 0 0 1 ${r},${-r} H${x + width - r} a${r},${r} 0 0 1 ${r},${r} V${base} Z`;
}

function Series({ spec }: { spec: ChartSpec }) {
  const { points } = spec;
  const top = niceCeil(spec.max);
  const plotW = W - MARGIN.left - MARGIN.right;
  const plotH = H - MARGIN.top - MARGIN.bottom;
  const base = MARGIN.top + plotH;
  const y = (v: number) => MARGIN.top + plotH * (1 - v / top);
  const slot = plotW / points.length;
  const cx = (i: number) => MARGIN.left + slot * (i + 0.5);
  const ticks = [0, top / 2, top];
  const peak = points.reduce((best, p, i) => (p.value > points[best].value ? i : best), 0);
  const labelEvery = points.length <= 6;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden focusable="false">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={MARGIN.left} x2={W - MARGIN.right} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
          <text x={MARGIN.left - 6} y={y(t) + 3.5} textAnchor="end" className="fill-muted-foreground" fontSize={10}>
            {formatCompact(t)}
          </text>
        </g>
      ))}

      {spec.kind === "columns" ? (
        points.map((p, i) => {
          const bw = Math.min(28, slot * 0.64);
          const x = cx(i) - bw / 2;
          return (
            <g key={`${p.label}-${i}`}>
              {p.value > 0 ? <path d={columnPath(x, bw, y(p.value), base)} fill={SERIES_COLOR} /> : null}
              {labelEvery || i === peak ? (
                <text x={cx(i)} y={y(p.value) - 4} textAnchor="middle" className="fill-foreground" fontSize={10} fontWeight={500}>
                  {formatCompact(p.value)}
                </text>
              ) : null}
              <title>{`${p.full}: ${p.text}`}</title>
            </g>
          );
        })
      ) : (
        <>
          <polyline
            points={points.map((p, i) => `${cx(i)},${y(p.value)}`).join(" ")}
            fill="none"
            stroke={SERIES_COLOR}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {[points.length - 1, peak].map((i, n) =>
            n === 1 && i === points.length - 1 ? null : (
              <g key={i}>
                <circle cx={cx(i)} cy={y(points[i].value)} r={4} fill={SERIES_COLOR} className="stroke-background" strokeWidth={2} />
                <text
                  x={cx(i)}
                  y={y(points[i].value) - 8}
                  textAnchor={i === points.length - 1 ? "end" : "middle"}
                  className="fill-foreground"
                  fontSize={10}
                  fontWeight={500}
                >
                  {formatCompact(points[i].value)}
                </text>
              </g>
            ),
          )}
          {points.map((p, i) => (
            <rect key={`${p.label}-${i}`} x={cx(i) - slot / 2} y={MARGIN.top} width={slot} height={plotH} fill="transparent">
              <title>{`${p.full}: ${p.text}`}</title>
            </rect>
          ))}
        </>
      )}

      {labelIndexes(points.length).map((i) => {
        const x = cx(i);
        const anchor = x < MARGIN.left + 26 ? "start" : x > W - MARGIN.right - 26 ? "end" : "middle";
        return (
          <text key={i} x={anchor === "start" ? MARGIN.left : anchor === "end" ? W - MARGIN.right : x} y={H - 8} textAnchor={anchor} className="fill-muted-foreground" fontSize={10}>
            {points[i].label}
          </text>
        );
      })}
    </svg>
  );
}

export function ChartView({ spec }: { spec: ChartSpec }) {
  const points: readonly ChartPoint[] = spec.points;
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2">
      <figcaption className="text-xs font-medium text-muted-foreground">{spec.title}</figcaption>
      <div role="img" aria-label={spec.summary} className="min-w-0">
        {spec.kind === "bars" ? <Bars spec={spec} /> : points.length > 0 ? <Series spec={spec} /> : null}
      </div>
      {spec.note ? <p className="text-xs text-muted-foreground">{spec.note}</p> : null}
    </figure>
  );
}
