// Charts under numeric Markdown tables, after omp's auto-graph: pick the
// chart from the table's shape (change, line, grouped bars, multiples, bars)
// and draw it as SVG in the theme's series colors (--tern-c1…c6).
import type { ReactElement } from "react";

export interface Table {
  header: string[];
  rows: string[][];
}

const ROW = /^\s*\|?(.*?)\|?\s*$/;

function cells(line: string): string[] {
  return ROW.exec(line)![1]!.split("|").map((cell) => cell.trim().replace(/\*\*|__|`/g, ""));
}

/** First pipe table in `source`, or null. */
export function parseTable(source: string): Table | null {
  const lines = source.split("\n").map((line) => line.trim());
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i]!.includes("|") || !/^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(lines[i + 1]!)) continue;
    const header = cells(lines[i]!);
    const rows: string[][] = [];
    for (let j = i + 2; j < lines.length && lines[j]!.includes("|"); j++) rows.push(cells(lines[j]!));
    return rows.length > 0 ? { header, rows } : null;
  }
  return null;
}

interface Num {
  n: number;
  unit: string;
}

const NUM = /^([-+−]?)\s*\$?\s*([\d,]*\.?\d+)\s*([a-zA-Zµ%/]*)\s*$/;

function num(text: string): Num | null {
  const m = NUM.exec(text);
  if (!m) return null;
  const n = Number(m[2]!.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return { n: m[1] === "-" || m[1] === "−" ? -n : n, unit: m[3]! };
}

const ARROW = /\s*(?:→|->)\s*/;

function change(text: string): { a: Num; b: Num } | null {
  const parts = text.split(ARROW);
  if (parts.length !== 2) return null;
  const a = num(parts[0]!);
  const b = num(parts[1]!);
  return a && b ? { a, b } : null;
}

const TEMPORAL = /^(\d{4}([-/]\d{1,2}){0,2}|\d{1,2}[-/]\d{1,2}([-/]\d{2,4})?|q[1-4]( ?\d{2,4})?|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*( \d{2,4})?|(mon|tue|wed|thu|fri|sat|sun)\w*|w(ee)?k ?\d+|day ?\d+|v?\d+(\.\d+)+|\d{1,2}:\d{2}|t\+?\d+\w*)$/i;

interface Series {
  name: string;
  values: (number | null)[];
  unit: string;
}

type Plan =
  | { kind: "change"; labels: string[]; series: string; before: (number | null)[]; after: (number | null)[]; unit: string }
  | { kind: "line"; labels: string[]; series: Series[] }
  | { kind: "bars"; labels: string[]; series: Series[] }
  | { kind: "multiples"; labels: string[]; series: Series[] };

export function planChart(table: Table): Plan | null {
  const width = table.header.length;
  const column = (c: number) => table.rows.map((row) => row[c] ?? "");
  const numericShare = (c: number) => column(c).filter((cell) => num(cell) !== null).length / table.rows.length;
  const changeShare = (c: number) => column(c).filter((cell) => change(cell) !== null).length / table.rows.length;

  const labelCol = Array.from({ length: width }, (_, c) => c).find((c) => numericShare(c) < 0.6 && changeShare(c) < 0.6);
  const labels = labelCol === undefined ? table.rows.map((_, i) => String(i + 1)) : column(labelCol);

  const changeCol = Array.from({ length: width }, (_, c) => c).find((c) => c !== labelCol && changeShare(c) >= 0.6);
  if (changeCol !== undefined) {
    const pairs = column(changeCol).map(change);
    return {
      kind: "change",
      labels,
      series: table.header[changeCol] ?? "",
      before: pairs.map((p) => p?.a.n ?? null),
      after: pairs.map((p) => p?.b.n ?? null),
      unit: pairs.find((p) => p)?.b.unit ?? "",
    };
  }

  const series: Series[] = [];
  for (let c = 0; c < width; c++) {
    if (c === labelCol || numericShare(c) < 0.6) continue;
    const parsed = column(c).map(num);
    series.push({
      name: table.header[c] ?? `Series ${series.length + 1}`,
      values: parsed.map((p) => p?.n ?? null),
      unit: parsed.find((p) => p)?.unit ?? "",
    });
  }
  if (series.length === 0) return null;

  const before = series.findIndex((s) => /^(before|old|baseline|base|main|prev(ious)?|was|from)\b/i.test(s.name));
  const after = series.findIndex((s) => /^(after|new|patched|optimi[sz]ed|now|current|to)\b/i.test(s.name));
  if (before !== -1 && after !== -1 && before !== after) {
    return {
      kind: "change",
      labels,
      series: `${series[before]!.name} → ${series[after]!.name}`,
      before: series[before]!.values,
      after: series[after]!.values,
      unit: series[after]!.unit,
    };
  }

  const shown = series.slice(0, 6);
  const temporal = labels.filter((label) => TEMPORAL.test(label.trim())).length / labels.length >= 0.8;
  if (temporal && labels.length >= 4) return { kind: "line", labels, series: shown };
  const units = new Set(shown.map((s) => s.unit));
  if (units.size > 1) return { kind: "multiples", labels, series: shown };
  return { kind: "bars", labels, series: shown };
}

// ---------------------------------------------------------------------------
// Drawing

const W = 720;
const FONT = 13;
const SMALL = 11;
const PAD = 12;
const color = (i: number) => `var(--tern-c${(i % 6) + 1})`;

export function format(n: number, unit: string): string {
  const abs = Math.abs(n);
  const text =
    abs >= 1e9 ? `${+(n / 1e9).toFixed(1)}B` : abs >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : abs >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : `${+n.toFixed(abs < 10 ? 2 : 1)}`;
  return unit === "%" ? `${text}%` : unit ? `${text} ${unit}` : text;
}

export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= max) return m * step;
  return 10 * step;
}

function labelWidth(labels: string[]): number {
  const longest = Math.max(...labels.map((label) => label.length), 4);
  return Math.min(220, Math.max(60, longest * 7.2 + 8));
}

function truncate(text: string, px: number): string {
  const max = Math.floor(px / 7.2);
  return text.length > max ? `${text.slice(0, Math.max(1, max - 1))}…` : text;
}

function Legend({ names, y, colors }: { names: string[]; y: number; colors?: string[] }) {
  let x = PAD;
  return (
    <g>
      {names.map((name, i) => {
        const at = x;
        x += 18 + name.length * 7 + 16;
        return (
          <g key={name} transform={`translate(${at},${y})`}>
            <rect width={10} height={10} y={-9} rx={2} fill={colors?.[i] ?? color(i)} />
            <text x={16} fontSize={SMALL} fill="var(--tern-fig-muted)">
              {name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Bars({ labels, series }: { labels: string[]; series: Series[] }): ReactElement {
  const lw = labelWidth(labels);
  const plotW = W - PAD * 2 - lw - 64;
  const bar = series.length > 1 ? 10 : 14;
  const rowH = bar * series.length + 10;
  const legend = series.length > 1 ? 22 : 0;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  const min = Math.min(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  const span = max - min || 1;
  const x0 = PAD + lw + ((0 - min) / span) * plotW;
  const height = legend + rowH * labels.length + PAD * 2;
  return (
    <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`Bar chart of ${series.map((s) => s.name).join(", ")}`}>
      {legend ? <Legend names={series.map((s) => s.name)} y={PAD + 8} /> : null}
      <line x1={x0} x2={x0} y1={legend + PAD} y2={height - PAD} stroke="var(--tern-fig-border)" />
      {labels.map((label, r) => {
        const y = legend + PAD + r * rowH + 5;
        return (
          <g key={`${label}-${r}`}>
            <text x={PAD + lw - 8} y={y + (rowH - 10) / 2 + 4} fontSize={FONT} textAnchor="end" fill="var(--tern-fig-fg)">
              {truncate(label, lw - 8)}
            </text>
            {series.map((s, i) => {
              const v = s.values[r];
              if (v === null || v === undefined) return null;
              const x = PAD + lw + ((Math.min(v, 0) - min) / span) * plotW;
              const w = Math.max(1.5, (Math.abs(v) / span) * plotW);
              return (
                <g key={s.name}>
                  <rect x={x} y={y + i * bar} width={w} height={bar - 2} rx={2} fill={color(i)} />
                  <text x={x + w + 6} y={y + i * bar + bar - 4} fontSize={SMALL} fill="var(--tern-fig-muted)">
                    {format(v, s.unit)}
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

function Change({ plan }: { plan: Extract<Plan, { kind: "change" }> }): ReactElement {
  const lw = labelWidth(plan.labels);
  const plotW = W - PAD * 2 - lw - 120;
  const rowH = 26;
  const all = [...plan.before, ...plan.after].filter((v): v is number => v !== null);
  const max = niceMax(Math.max(0, ...all));
  const min = Math.min(0, ...all);
  const span = max - min || 1;
  const sx = (v: number) => PAD + lw + ((v - min) / span) * plotW;
  const height = rowH * plan.labels.length + PAD * 2 + 22;
  return (
    <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`Change chart of ${plan.series}`}>
      <Legend names={["before", "after: up", "after: down"]} colors={["var(--tern-fig-muted)", "var(--tern-c1)", "var(--tern-c2)"]} y={PAD + 8} />
      {plan.labels.map((label, r) => {
        const a = plan.before[r];
        const b = plan.after[r];
        const y = 22 + PAD + r * rowH + rowH / 2;
        if (a === null || a === undefined || b === null || b === undefined) return null;
        const pct = a !== 0 ? ((b - a) / Math.abs(a)) * 100 : null;
        const tone = b === a ? "var(--tern-fig-muted)" : b > a ? "var(--tern-c1)" : "var(--tern-c2)";
        return (
          <g key={`${label}-${r}`}>
            <text x={PAD + lw - 8} y={y + 4} fontSize={FONT} textAnchor="end" fill="var(--tern-fig-fg)">
              {truncate(label, lw - 8)}
            </text>
            <line x1={sx(a)} x2={sx(b)} y1={y} y2={y} stroke={tone} strokeWidth={3} strokeLinecap="round" opacity={0.5} />
            <circle cx={sx(a)} cy={y} r={4.5} fill="var(--tern-fig-muted)" />
            <circle cx={sx(b)} cy={y} r={5.5} fill={tone} />
            <text x={Math.max(sx(a), sx(b)) + 10} y={y + 4} fontSize={SMALL} fill="var(--tern-fig-muted)">
              {`${format(a, plan.unit)} → ${format(b, plan.unit)}${pct === null ? "" : ` (${pct >= 0 ? "+" : "−"}${Math.abs(Math.round(pct))}%)`}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Line({ labels, series }: { labels: string[]; series: Series[] }): ReactElement {
  const height = 260;
  const top = PAD + (series.length > 1 ? 22 : 6);
  const left = PAD + 52;
  const bottom = height - PAD - 22;
  const right = W - PAD - 8;
  const values = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const max = niceMax(Math.max(0, ...values));
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const sx = (i: number) => left + (labels.length === 1 ? 0 : (i / (labels.length - 1)) * (right - left));
  const sy = (v: number) => bottom - ((v - min) / span) * (bottom - top);
  const ticks = [min, min + span / 2, max];
  const every = Math.ceil(labels.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`Line chart of ${series.map((s) => s.name).join(", ")}`}>
      {series.length > 1 ? <Legend names={series.map((s) => s.name)} y={PAD + 8} /> : null}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={right} y1={sy(t)} y2={sy(t)} stroke="var(--tern-fig-border)" strokeDasharray={t === min ? undefined : "2 4"} />
          <text x={left - 8} y={sy(t) + 4} fontSize={SMALL} textAnchor="end" fill="var(--tern-fig-muted)">
            {format(t, series[0]?.unit ?? "")}
          </text>
        </g>
      ))}
      {labels.map((label, i) =>
        i % every === 0 || i === labels.length - 1 ? (
          <text key={`${label}-${i}`} x={sx(i)} y={bottom + 16} fontSize={SMALL} textAnchor="middle" fill="var(--tern-fig-muted)">
            {truncate(label, 90)}
          </text>
        ) : null,
      )}
      {series.map((s, si) => {
        const points = s.values
          .map((v, i) => (v === null ? null : `${sx(i)},${sy(v)}`))
          .filter((p): p is string => p !== null);
        return (
          <g key={s.name}>
            <polyline points={points.join(" ")} fill="none" stroke={color(si)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {s.values.map((v, i) => (v === null ? null : <circle key={i} cx={sx(i)} cy={sy(v)} r={2.5} fill={color(si)} />))}
          </g>
        );
      })}
    </svg>
  );
}

export function Chart({ table }: { table: Table }): ReactElement | null {
  const plan = planChart(table);
  if (plan === null) return null;
  switch (plan.kind) {
    case "change":
      return <Change plan={plan} />;
    case "line":
      return <Line labels={plan.labels} series={plan.series} />;
    case "bars":
      return <Bars labels={plan.labels} series={plan.series} />;
    case "multiples":
      return (
        <div className="tern-multiples">
          {plan.series.map((s) => (
            <figure key={s.name}>
              <figcaption>{s.name}</figcaption>
              <Bars labels={plan.labels} series={[s]} />
            </figure>
          ))}
        </div>
      );
  }
}
