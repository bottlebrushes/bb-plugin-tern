// The ```openui renderer, loaded on demand (fence.tsx imports this lazily, so OpenUI's
// runtime and its zod ride in a chunk only replies with a block fetch). It pairs the
// catalog (schema.ts) with Tern-styled React components and runs OpenUI's Renderer
// over the fence body as it streams. Buttons' @ToAssistant sends the reader's message
// to this thread; @OpenUrl opens the link. Slider, toggle and choice positions
// survive the block scrolling out and back (state is kept per message fence).
import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Markdown, useSdk, type ExperimentalCodeFenceRendererProps } from "@get-bb/plugin-sdk/app";
import {
  Renderer,
  createLibrary,
  useIsStreaming,
  useStateField,
  useTriggerAction,
  type ActionEvent,
  type ComponentRenderer,
  type ParseResult,
} from "@openuidev/react-lang";
import { Glyph } from "../glyphs";
import { BarChart, Donut, LineChart, Sparkline, formatValue, useWidth, type Format } from "./charts";
import { ROOT, catalog, componentGroups, functions } from "./schema";

// The renderer receives props already validated against the catalog's schemas.
// biome-ignore lint/suspicious/noExplicitAny: each renderer reads its own schema's props
type R = ComponentRenderer<any>;

const TONE: Record<string, string> = {
  default: "var(--tern-t1)",
  muted: "var(--tern-t3)",
  accent: "var(--tern-accent)",
  success: "var(--tern-ok)",
  warning: "var(--tern-warn)",
  error: "var(--tern-bad)",
};
const tone = (t: unknown, fallback = "default") => TONE[typeof t === "string" ? t : fallback] ?? TONE[fallback];

const CALLOUT: Record<string, { icon: "info" | "lightbulb" | "warning" | "sparkles"; tone: string }> = {
  note: { icon: "info", tone: "accent" },
  tip: { icon: "lightbulb", tone: "success" },
  warning: { icon: "warning", tone: "warning" },
  insight: { icon: "sparkles", tone: "teal" },
};

const str = (v: unknown): string => (v === null || v === undefined ? "" : typeof v === "string" ? v : String(v));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** A Markdown table from columns and rows, so Table gets Tern's table card and striping. */
function markdownTable(columns: string[], rows: unknown[][]): string {
  const cell = (v: unknown) => str(v).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const head = `| ${columns.map(cell).join(" | ")} |`;
  const rule = `| ${columns.map(() => "---").join(" | ")} |`;
  return [head, rule, ...rows.map((r) => `| ${columns.map((_, i) => cell(r[i])).join(" | ")} |`)].join("\n");
}

const renderers: Record<string, R> = {
  Stack: ({ props, renderNode }) => (
    <div className="tou-stack" data-dir={props.direction ?? "column"} data-gap={props.gap ?? "m"} data-align={props.align}>
      {renderNode(props.children)}
    </div>
  ),
  Card: ({ props, renderNode }) => (
    <section className="tou-card">
      {props.title ? (
        <header className="tou-card-head">
          <div className="tou-card-title">{props.title}</div>
          {props.subtitle ? <div className="tou-card-sub">{props.subtitle}</div> : null}
        </header>
      ) : null}
      <div className="tou-card-body">{renderNode(props.children)}</div>
    </section>
  ),
  Grid: ({ props, renderNode }) => (
    <div className="tou-grid" style={{ "--cols": Math.min(4, Math.max(1, Math.round(props.columns ?? 2))) } as CSSProperties}>
      {renderNode(props.children)}
    </div>
  ),
  Rows: ({ props, renderNode }) => <div className="tou-rows">{renderNode(props.rows)}</div>,
  Row: ({ props, renderNode }) => (
    <div className="tou-row" data-media={props.media ? "" : undefined}>
      {props.media ? <div className="tou-row-media">{renderNode(props.media)}</div> : null}
      <div className="tou-row-text">
        <div className="tou-row-title">{props.title}</div>
        {props.body ? <Markdown className="tou-row-body" content={str(props.body)} /> : null}
      </div>
      {props.note ? <div className="tou-row-note">{props.note}</div> : null}
    </div>
  ),
  Divider: () => <hr className="tou-hr" />,
  Heading: ({ props }) => (
    <div className="tou-heading" data-level={Math.min(3, Math.max(1, Math.round(props.level ?? 2)))} role="heading" aria-level={Math.min(3, Math.max(1, Math.round(props.level ?? 2))) + 1}>
      {props.text}
    </div>
  ),
  Text: ({ props }) => (
    <div className="tou-text" data-size={props.size ?? "m"} style={props.tone && props.tone !== "default" ? { color: tone(props.tone) } : undefined}>
      <Markdown content={str(props.text)} />
    </div>
  ),
  Stat: ({ props }) => (
    <div className="tou-stat">
      <div className="tern-stat-label">{props.label}</div>
      <div className="tern-stat-value">{str(props.value)}</div>
      {props.delta ? (
        <div className="tou-stat-delta" style={{ color: tone(props.tone, "muted") }}>
          {props.delta}
        </div>
      ) : null}
    </div>
  ),
  Badge: ({ props }) => (
    <span className="tou-badge" style={{ "--tone": tone(props.tone, "muted") } as CSSProperties}>
      {props.text}
    </span>
  ),
  Callout: ({ props }) => {
    const kind = CALLOUT[props.tone ?? "note"] ?? CALLOUT.note;
    return (
      <div className="tern-callout" data-tone={kind.tone}>
        <Glyph name={kind.icon} className="tern-co-ic" />
        <div className="tern-co-body">
          {props.title ? <div className="tern-co-title">{props.title}</div> : null}
          <Markdown content={str(props.text)} />
        </div>
      </div>
    );
  },
  Table: ({ props }) => <Markdown className="tou-table" content={markdownTable(arr(props.columns).map(str), arr(props.rows).map(arr))} />,
  Progress: ({ props }) => {
    const max = typeof props.max === "number" && props.max > 0 ? props.max : 100;
    const pct = Math.max(0, Math.min(1, (Number(props.value) || 0) / max));
    return (
      <div className="tou-progress">
        {props.label ? (
          <div className="tou-progress-head">
            <span>{props.label}</span>
            <span>{Math.round(pct * 100)}%</span>
          </div>
        ) : null}
        <div className="tou-progress-track">
          <div className="tou-progress-fill" style={{ width: `${pct * 100}%`, background: tone(props.tone, "accent") }} />
        </div>
      </div>
    );
  },
  LineChart: ({ props }) => (
    <Figure title={props.title} compact={props.compact}>
      {(width) => <LineChart series={arr(props.series) as never} labels={arr(props.labels).map(str)} compact={props.compact} format={props.format} width={width} />}
    </Figure>
  ),
  BarChart: ({ props }) => (
    <Figure title={props.title} compact={props.compact}>
      {(width) => (
        <BarChart labels={arr(props.labels).map(str)} series={arr(props.series) as never} vertical={props.vertical} compact={props.compact} format={props.format} width={width} />
      )}
    </Figure>
  ),
  Donut: ({ props }) => <Donut segments={arr(props.segments) as never} center={props.center} />,
  Sparkline: ({ props }) => <Sparkline values={arr(props.values)} tone={tone(props.tone, "accent")} />,
  Slider: ({ props }) => <SliderControl {...props} />,
  Toggle: ({ props }) => <ToggleControl {...props} />,
  Choice: ({ props }) => <ChoiceControl {...props} />,
  Button: ({ props }) => <ButtonControl {...props} />,
};

function Figure({ title, compact, children }: { title?: string; compact?: boolean; children: (width: number | undefined) => ReactNode }) {
  const [ref, width] = useWidth();
  return (
    <figure ref={ref} className="tou-figure" data-compact={compact ? "" : undefined}>
      {title ? <figcaption>{title}</figcaption> : null}
      {children(width)}
    </figure>
  );
}

function SliderControl(props: { name: string; value?: number; min: number; max: number; step?: number; label?: string; format?: Format }) {
  const field = useStateField(props.name, props.value);
  const streaming = useIsStreaming();
  const value = typeof field.value === "number" ? field.value : props.min;
  return (
    <label className="tou-slider">
      <span className="tou-control-label">{props.label ?? props.name}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? "any"}
        value={value}
        disabled={streaming}
        onChange={(e) => field.setValue(Number(e.currentTarget.value))}
        style={{ "--fill": `${((value - props.min) / (props.max - props.min || 1)) * 100}%` } as CSSProperties}
      />
      <output className="tou-slider-value">{formatValue(value, props.format)}</output>
    </label>
  );
}

function ToggleControl(props: { name: string; value?: boolean; label: string }) {
  const field = useStateField(props.name, props.value);
  const streaming = useIsStreaming();
  const on = field.value === true;
  return (
    <button type="button" role="switch" aria-checked={on} className="tou-toggle" disabled={streaming} onClick={() => field.setValue(!on)}>
      <span className="tou-toggle-track" data-on={on ? "" : undefined}>
        <span className="tou-toggle-knob" />
      </span>
      <span>{props.label}</span>
    </button>
  );
}

function ChoiceControl(props: { name: string; value?: string; options: string[]; label?: string }) {
  const field = useStateField(props.name, props.value);
  const streaming = useIsStreaming();
  const options = arr(props.options).map(str);
  const current = typeof field.value === "string" ? field.value : options[0];
  return (
    <div className="tou-choice-wrap">
      {props.label ? <span className="tou-control-label">{props.label}</span> : null}
      <div className="tou-choice" role="radiogroup" aria-label={props.label ?? props.name}>
        {options.map((option) => (
          <button key={option} type="button" role="radio" aria-checked={option === current} disabled={streaming} onClick={() => field.setValue(option)}>
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

function ButtonControl(props: { label: string; action?: unknown; variant?: "primary" | "secondary" }) {
  const trigger = useTriggerAction();
  const streaming = useIsStreaming();
  return (
    <button type="button" className="tou-button" data-variant={props.variant ?? "primary"} disabled={streaming} onClick={() => trigger(props.label, undefined, props.action as never)}>
      {props.label}
    </button>
  );
}

const library = createLibrary({
  components: catalog.map((spec) => ({ ...spec, component: renderers[spec.name] })),
  componentGroups,
  functions,
  root: ROOT,
});

/** $variable values per fence, so a block that scrolls out and back keeps its positions. */
const savedState = new Map<string, Record<string, unknown>>();

export default function OpenUIBlock({ code, status, index, message, Original }: ExperimentalCodeFenceRendererProps) {
  const sdk = useSdk();
  const key = `${message.id}#openui#${index}`;
  const [initialState] = useState(() => savedState.get(key));
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const streaming = status === "streaming";

  const onAction = useCallback(
    (event: ActionEvent) => {
      if (event.type === "open_url") {
        const url = str(event.params.url);
        if (/^https?:\/\//i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
        return;
      }
      if (event.type !== "continue_conversation") return;
      const text = str(event.params.message) || event.humanFriendlyMessage;
      if (!text) return;
      const context = event.params.context;
      void sdk.threads.send({
        threadId: message.threadId,
        mode: "queue-if-active",
        input: [
          { type: "text", text, mentions: [] },
          ...(context === undefined || context === null
            ? []
            : [{ type: "text" as const, text: `Context from the block: ${JSON.stringify(context)}`, mentions: [], visibility: "agent-only" as const }]),
        ],
      });
    },
    [sdk, message.threadId],
  );

  const onStateUpdate = useCallback((state: Record<string, unknown>) => savedState.set(key, state), [key]);
  const failed = useMemo(() => !streaming && parsed !== null && parsed.root === null, [streaming, parsed]);

  if (failed) return <Original />;
  return (
    <div className="tou" data-streaming={streaming ? "" : undefined}>
      <Renderer
        response={code}
        library={library}
        isStreaming={streaming}
        initialState={initialState}
        onStateUpdate={onStateUpdate}
        onAction={onAction}
        onParseResult={setParsed}
      />
    </div>
  );
}
