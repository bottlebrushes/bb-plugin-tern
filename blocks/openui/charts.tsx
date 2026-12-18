// The ```openui charts: line (smooth monotone curves, dashed reference series,
// uncertainty bands), bar, donut and sparkline, drawn as SVG in Tern's figure palette
// like ```chart. A compact line or bar chart is a thumbnail for Row media and small
// multiples: an L-shaped axis and only the first and last x labels.
import { useCallback, useRef, useState, type ReactElement } from "react";
import { format as formatUnit, niceMax } from "../chart";

/**
 * The element's width in CSS pixels, so a full-size chart draws at the size it shows:
 * a chart in a narrow Grid column keeps 11px labels instead of shrinking a 720-wide one.
 */
export function useWidth(): [(el: HTMLElement | null) => void, number | undefined] {
  const [width, setWidth] = useState<number>();
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    observer.current = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.current.observe(el);
  }, []);
  return [ref, width];
}

/** Drawing width: compact charts are fixed thumbnails; full ones follow their container. */
const drawWidth = (compact: boolean | undefined, width: number | undefined) => (compact ? 240 : Math.max(280, width ?? 720));

export type Format = "number" | "percent" | "currency";

const color = (i: number) => `var(--tern-c${(i % 6) + 1})`;

export function formatValue(n: number, format: Format | undefined): string {
  if (format === "percent") return formatUnit(n, "%");
  if (format === "currency") return `${n < 0 ? "−" : ""}$${formatUnit(Math.abs(n), "")}`;
  return formatUnit(n, "");
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** y range: starts at 0 when the data sits well above it, padded so lines clear the frame. */
function domain(values: number[]): [number, number] {
  if (values.length === 0) return [0, 1];
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min >= 0 && min <= max * 0.5) min = 0;
  const pad = (max - min || Math.abs(max) || 1) * 0.08;
  return [min === 0 ? 0 : min - pad, max + pad];
}

/**
 * A monotone cubic through the points (Fritsch–Carlson): smooth, but never
 * overshooting the data, so a plateau stays flat and a peak stays where it is.
 */
function smooth(points: [number, number][]): string {
  const n = points.length;
  if (n === 0) return "";
  if (n < 3) return points.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join("");
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1][0] - points[i][0]);
    slope.push((points[i + 1][1] - points[i][1]) / (dx[i] || 1));
  }
  const t = new Array<number>(n);
  t[0] = slope[0];
  t[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / slope[i];
    const b = t[i + 1] / slope[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * slope[i];
      t[i + 1] = k * b * slope[i];
    }
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const h = dx[i] / 3;
    d += `C${x0 + h},${y0 + t[i] * h} ${x1 - h},${y1 - t[i + 1] * h} ${x1},${y1}`;
  }
  return d;
}

/** Splits a series at missing values so a gap breaks the line instead of bridging it. */
function runs(values: unknown[]): number[][] {
  const out: number[][] = [];
  let run: number[] = [];
  values.forEach((v, i) => {
    if (finite(v)) run.push(i);
    else if (run.length) {
      out.push(run);
      run = [];
    }
  });
  if (run.length) out.push(run);
  return out;
}

export interface LineSeries {
  name: string;
  values: unknown[];
  dashed?: boolean;
  low?: unknown[];
  high?: unknown[];
}

function Legend({ names, dashed, x0, y }: { names: string[]; dashed: boolean[]; x0: number; y: number }) {
  let x = x0;
  return (
    <g>
      {names.map((name, i) => {
        const at = x;
        x += 26 + name.length * 6.6 + 16;
        return (
          <g key={`${name}-${i}`} transform={`translate(${at},${y})`}>
            <line x1={0} x2={18} y1={-4} y2={-4} stroke={color(i)} strokeWidth={2} strokeDasharray={dashed[i] ? "4 3" : undefined} strokeLinecap="round" />
            <text x={24} fontSize={11} fill="var(--tern-fig-muted)">
              {name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function LineChart({
  series,
  labels,
  compact,
  format,
  width,
}: {
  series: LineSeries[];
  labels?: string[];
  compact?: boolean;
  format?: Format;
  width?: number;
}): ReactElement | null {
  const count = Math.max(0, ...series.map((s) => s.values.length));
  if (count === 0) return null;
  const W = drawWidth(compact, width);
  const H = compact ? 124 : 240;
  const legend = !compact && series.length > 1 ? 22 : 0;
  const top = (compact ? 8 : 12) + legend;
  const left = compact ? 4 : 56;
  const right = W - (compact ? 6 : 14);
  const bottom = H - (compact ? 20 : 28);
  const all = series.flatMap((s) => [...s.values, ...(s.low ?? []), ...(s.high ?? [])]).filter(finite);
  const [min, max] = compact ? domain(all) : (() => {
    const [lo, hi] = domain(all);
    return [lo, lo === 0 ? niceMax(hi) : hi] as const;
  })();
  const span = max - min || 1;
  const sx = (i: number) => left + (count === 1 ? (right - left) / 2 : (i / (count - 1)) * (right - left));
  const sy = (v: number) => bottom - ((v - min) / span) * (bottom - top);
  const ticks = compact ? [] : [min, min + span / 2, max];
  const xs = labels ?? [];
  const every = Math.max(1, Math.ceil(xs.length / 8));
  const xShown = compact ? xs.map((_, i) => i === 0 || i === xs.length - 1) : xs.map((_, i) => i % every === 0 || i === xs.length - 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tou-chart" data-compact={compact ? "" : undefined} role="img" aria-label={`Line chart of ${series.map((s) => s.name).join(", ")}`}>
      {legend ? <Legend names={series.map((s) => s.name)} dashed={series.map((s) => !!s.dashed)} x0={left} y={14} /> : null}
      {compact ? (
        <path d={`M${left},${top - 2}V${bottom}H${right}`} fill="none" stroke="var(--tern-fig-border)" />
      ) : (
        ticks.map((t, i) => (
          <g key={i}>
            <line x1={left} x2={right} y1={sy(t)} y2={sy(t)} stroke="var(--tern-fig-border)" strokeDasharray={i === 0 ? undefined : "2 4"} />
            <text x={left - 8} y={sy(t) + 4} fontSize={11} textAnchor="end" fill="var(--tern-fig-muted)">
              {formatValue(t, format)}
            </text>
          </g>
        ))
      )}
      {xs.map((label, i) =>
        xShown[i] && i < count ? (
          <text
            key={`${label}-${i}`}
            x={sx(i)}
            y={bottom + (compact ? 14 : 18)}
            fontSize={compact ? 10 : 11}
            textAnchor={compact ? (i === 0 ? "start" : "end") : "middle"}
            fill="var(--tern-fig-muted)"
          >
            {label}
          </text>
        ) : null,
      )}
      {series.map((s, si) =>
        s.low && s.high
          ? runs(s.values.map((_, i) => (finite(s.low?.[i]) && finite(s.high?.[i]) ? 0 : null))).map((run, ri) => {
              const upper = smooth(run.map((i) => [sx(i), sy(s.high![i] as number)]));
              const lower = smooth(run.map((i) => [sx(i), sy(s.low![i] as number)] as [number, number]).reverse());
              return <path key={`band-${si}-${ri}`} d={`${upper}L${lower.slice(1)}Z`} fill={color(si)} opacity={0.16} />;
            })
          : null,
      )}
      {series.map((s, si) =>
        runs(s.values).map((run, ri) => (
          <path
            key={`line-${si}-${ri}`}
            d={smooth(run.map((i) => [sx(i), sy(s.values[i] as number)]))}
            fill="none"
            stroke={color(si)}
            strokeWidth={compact ? 1.75 : 2}
            strokeDasharray={s.dashed ? (compact ? "3 3" : "5 4") : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={s.dashed ? 0.85 : 1}
          />
        )),
      )}
    </svg>
  );
}

export function BarChart({
  labels,
  series,
  vertical,
  compact,
  format,
  width,
}: {
  labels: string[];
  series: { name: string; values: unknown[] }[];
  vertical?: boolean;
  compact?: boolean;
  format?: Format;
  width?: number;
}): ReactElement | null {
  if (labels.length === 0 || series.length === 0) return null;
  const values = series.flatMap((s) => s.values.filter(finite));
  const lo = Math.min(0, ...values);
  const hi = niceMax(Math.max(0, ...values));
  const span = hi - lo || 1;
  if (vertical || compact) {
    const W = drawWidth(compact, width);
    const H = compact ? 124 : 260;
    const legend = !compact && series.length > 1 ? 22 : 0;
    const top = (compact ? 8 : 12) + legend;
    const left = compact ? 4 : 56;
    const right = W - (compact ? 6 : 14);
    const bottom = H - (compact ? 20 : 30);
    const band = (right - left) / labels.length;
    const bar = Math.min(compact ? 22 : 36, (band * 0.72) / series.length);
    const sy = (v: number) => bottom - ((v - lo) / span) * (bottom - top);
    const zero = sy(0);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="tou-chart" data-compact={compact ? "" : undefined} role="img" aria-label={`Bar chart of ${series.map((s) => s.name).join(", ")}`}>
        {legend ? <Legend names={series.map((s) => s.name)} dashed={series.map(() => false)} x0={left} y={14} /> : null}
        {compact ? null : (
          [lo, lo + span / 2, hi].map((t, i) => (
            <g key={i}>
              <line x1={left} x2={right} y1={sy(t)} y2={sy(t)} stroke="var(--tern-fig-border)" strokeDasharray={i === 0 ? undefined : "2 4"} />
              <text x={left - 8} y={sy(t) + 4} fontSize={11} textAnchor="end" fill="var(--tern-fig-muted)">
                {formatValue(t, format)}
              </text>
            </g>
          ))
        )}
        <line x1={left} x2={right} y1={zero} y2={zero} stroke="var(--tern-fig-border)" />
        {labels.map((label, li) => {
          const x0 = left + li * band + (band - bar * series.length) / 2;
          const shown = !compact || li === 0 || li === labels.length - 1;
          return (
            <g key={`${label}-${li}`}>
              {series.map((s, si) => {
                const v = s.values[li];
                if (!finite(v)) return null;
                const y = Math.min(sy(v), zero);
                return <rect key={si} x={x0 + si * bar} y={y} width={Math.max(1, bar - 2)} height={Math.max(1, Math.abs(zero - sy(v)))} rx={2} fill={color(si)} />;
              })}
              {shown ? (
                <text x={left + li * band + band / 2} y={bottom + (compact ? 14 : 18)} fontSize={compact ? 10 : 11} textAnchor="middle" fill="var(--tern-fig-muted)">
                  {label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    );
  }
  const W = drawWidth(false, width);
  const lw = Math.min(W * 0.3, 220, Math.max(60, Math.max(...labels.map((l) => l.length)) * 7.2 + 8));
  const plotW = W - 24 - lw - 64;
  const bar = series.length > 1 ? 10 : 14;
  const rowH = bar * series.length + 10;
  const legend = series.length > 1 ? 22 : 0;
  const H = legend + rowH * labels.length + 24;
  const x0 = 12 + lw + ((0 - lo) / span) * plotW;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tou-chart" role="img" aria-label={`Bar chart of ${series.map((s) => s.name).join(", ")}`}>
      {legend ? <Legend names={series.map((s) => s.name)} dashed={series.map(() => false)} x0={12} y={20} /> : null}
      <line x1={x0} x2={x0} y1={legend + 12} y2={H - 12} stroke="var(--tern-fig-border)" />
      {labels.map((label, r) => {
        const y = legend + 12 + r * rowH + 5;
        return (
          <g key={`${label}-${r}`}>
            <text x={12 + lw - 8} y={y + (rowH - 10) / 2 + 4} fontSize={13} textAnchor="end" fill="var(--tern-fig-fg)">
              {label}
            </text>
            {series.map((s, i) => {
              const v = s.values[r];
              if (!finite(v)) return null;
              const x = 12 + lw + ((Math.min(v, 0) - lo) / span) * plotW;
              const w = Math.max(1.5, (Math.abs(v) / span) * plotW);
              return (
                <g key={i}>
                  <rect x={x} y={y + i * bar} width={w} height={bar - 2} rx={2} fill={color(i)} />
                  <text x={x + w + 6} y={y + i * bar + bar - 4} fontSize={11} fill="var(--tern-fig-muted)">
                    {formatValue(v, format)}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

export function Donut({ segments, center }: { segments: { label: string; value: unknown }[]; center?: string }): ReactElement | null {
  const parts = segments.filter((s): s is { label: string; value: number } => finite(s.value) && s.value > 0);
  const total = parts.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return null;
  const r = 52;
  const C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="tou-donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={`Donut of ${parts.map((p) => p.label).join(", ")}`}>
        <circle cx={70} cy={70} r={r} fill="none" stroke="var(--tern-fig-border)" strokeWidth={16} />
        {parts.map((p, i) => {
          const len = (p.value / total) * C;
          const gap = parts.length > 1 ? Math.min(2, len / 3) : 0;
          const dash = `${Math.max(0, len - gap)} ${C}`;
          const el = <circle key={i} cx={70} cy={70} r={r} fill="none" stroke={color(i)} strokeWidth={16} strokeDasharray={dash} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />;
          offset += len;
          return el;
        })}
        {center ? (
          <text x={70} y={75} textAnchor="middle" fontSize={16} fontWeight={600} fill="var(--tern-fig-fg)">
            {center}
          </text>
        ) : null}
      </svg>
      <ul className="tou-legend">
        {parts.map((p, i) => (
          <li key={i}>
            <span className="tou-swatch" style={{ background: color(i) }} />
            <span className="tou-legend-label">{p.label}</span>
            <span className="tou-legend-value">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Sparkline({ values, tone }: { values: unknown[]; tone: string }): ReactElement | null {
  const nums = values.filter(finite);
  if (nums.length < 2) return null;
  const W = 120;
  const H = 36;
  const [min, max] = domain(nums);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => (finite(v) ? ([2 + (i / (values.length - 1)) * (W - 6), H - 3 - ((v - min) / span) * (H - 6)] as [number, number]) : null))
    .filter((p): p is [number, number] => p !== null);
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tou-spark" style={{ color: tone }} role="img" aria-label="Trend">
      <path d={smooth(pts)} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={2.5} fill="currentColor" />
    </svg>
  );
}
