// Code-fence renderers registered in app.tsx: ````tern blocks, ```svg figures, ```chart tables.
import { useMemo } from "react";
import {
  Markdown,
  experimental_WideBlock as WideBlock,
  experimental_useCodeTheme as useCodeTheme,
  type ExperimentalCodeFenceRendererProps,
} from "@get-bb/plugin-sdk/app";
import { Chart, parseTable } from "./chart";
import { parseTern } from "./parse";
import { TernNodes } from "./render";

export function TernFence({ code, message }: ExperimentalCodeFenceRendererProps) {
  const nodes = useMemo(() => parseTern(code), [code]);
  return (
    <div className="tern-blocks">
      <TernNodes nodes={nodes} ctx={{ message }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// ```svg: theme the author-facing variables, then show it as an <img> so the
// markup can't run script or fetch anything.

const PALETTE = ["fg", "muted", "border", "surface", "accent", "success", "warning", "error", "c1", "c2", "c3", "c4", "c5", "c6"];

function themedSvg(code: string): { src: string; width: number | null } | null {
  const start = code.search(/<svg[\s>]/i);
  const end = code.toLowerCase().lastIndexOf("</svg>");
  if (start === -1 || end === -1) return null;
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const colors = new Map(PALETTE.map((name) => [name, style.getPropertyValue(`--tern-fig-${name}`).trim()]));
  let svg = code.slice(start, end + 6).replace(/var\(\s*--([\w-]+)\s*(?:,\s*([^)]*))?\)/g, (match, name: string, fallback?: string) =>
    colors.get(name) || fallback?.trim() || match,
  );
  // Root defaults, added only where the author didn't set them (a duplicate attribute is invalid XML).
  const rootTag = svg.slice(0, svg.indexOf(">"));
  const defaults: [string, string][] = [
    ["xmlns", "http://www.w3.org/2000/svg"],
    ["color", colors.get("fg") ?? "currentColor"],
    ["font-family", "Geist, -apple-system, system-ui, sans-serif"],
  ];
  for (const [name, value] of defaults) {
    if (!new RegExp(`\\s${name}\\s*=`).test(rootTag)) svg = svg.replace(/<svg\b/i, `<svg ${name}="${value}"`);
  }
  const viewBox = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)/i.exec(svg);
  const width = /<svg[^>]*\swidth\s*=\s*["']?([\d.]+)(px)?["'\s>]/i.exec(svg);
  return {
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    width: width ? Number(width[1]) : viewBox ? Number(viewBox[1]) : null,
  };
}

export function SvgFence({ code, status, Original }: ExperimentalCodeFenceRendererProps) {
  const { mode } = useCodeTheme();
  // Recompute when the palette flips light/dark.
  const image = useMemo(() => (status === "streaming" ? null : themedSvg(code)), [code, status, mode]);
  if (image === null) return <Original />;
  return (
    <WideBlock fit="content">
      <figure className="tern-figure">
        <img src={image.src} alt="" style={image.width ? { width: image.width } : undefined} draggable={false} />
      </figure>
    </WideBlock>
  );
}

// ---------------------------------------------------------------------------
// ```chart: the table as bb renders it, with a chart underneath.

export function ChartFence({ code, status, message }: ExperimentalCodeFenceRendererProps) {
  const title = /^\s*title:\s*(.+)$/im.exec(code.split("\n", 1)[0] ?? "")?.[1]?.trim() ?? null;
  const body = title === null ? code : code.slice(code.indexOf("\n") + 1);
  const table = useMemo(() => (status === "streaming" ? null : parseTable(body)), [body, status]);
  return (
    <figure className="tern-chart">
      {title ? <figcaption className="tern-block-title">{title}</figcaption> : null}
      <Markdown content={body} experimental_message={message} className="tern-md" />
      {table ? (
        <div className="tern-chart-plot">
          <Chart table={table} />
        </div>
      ) : null}
    </figure>
  );
}
