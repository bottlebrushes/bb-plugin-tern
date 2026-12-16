// Port of omp's `:::` block grammar (packages/tui/src/text/markdown/directives.ts):
// same opener/closer rules, colon-stack nesting, aliases, code-fence skipping,
// implicit tab/column/card grouping, and unclosed blocks while a reply streams.

export type BlockKind =
  | "callout"
  | "fold"
  | "tabs"
  | "tab"
  | "columns"
  | "column"
  | "cards"
  | "card"
  | "steps"
  | "stats"
  | "tree";

export type Tone = "accent" | "success" | "violet" | "warning" | "error" | "teal";

interface BlockSpec {
  kind: BlockKind;
  label?: string;
  tone?: Tone;
}

const SPECS: Record<string, BlockSpec> = {
  note: { kind: "callout", label: "Note", tone: "accent" },
  tip: { kind: "callout", label: "Tip", tone: "success" },
  important: { kind: "callout", label: "Important", tone: "violet" },
  warning: { kind: "callout", label: "Warning", tone: "warning" },
  caution: { kind: "callout", label: "Caution", tone: "error" },
  insight: { kind: "callout", label: "Insight", tone: "teal" },
  details: { kind: "fold", label: "Details" },
  tabs: { kind: "tabs" },
  tab: { kind: "tab" },
  columns: { kind: "columns" },
  column: { kind: "column" },
  cards: { kind: "cards" },
  card: { kind: "card" },
  steps: { kind: "steps" },
  stats: { kind: "stats" },
  tree: { kind: "tree" },
};

const ALIASES: Record<string, string> = {
  info: "note",
  hint: "tip",
  warn: "warning",
  danger: "caution",
  error: "caution",
  fold: "details",
  timeline: "steps",
  metrics: "stats",
  grid: "cards",
};

const OPENER = /^ {0,3}(:{3,})[ \t]*([A-Za-z][A-Za-z0-9-]*)(?![A-Za-z0-9-])(?=[ \t[]|$)(.*)$/;
const CLOSER = /^ {0,3}(:{3,})[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

export interface MarkdownNode {
  type: "md";
  text: string;
}

export interface BlockNode {
  type: "block";
  /** Canonical name after alias resolution (`note`, `tabs`, ...). */
  name: string;
  kind: BlockKind;
  label: string | null;
  tone: Tone | null;
  title: string;
  children: TernNode[];
  /** False while the closing `:::` has not arrived (streaming or cut-off reply). */
  closed: boolean;
  implicit: boolean;
}

export type TernNode = MarkdownNode | BlockNode;

export function resolveName(raw: string): { name: string; spec: BlockSpec } | null {
  const lower = raw.toLowerCase();
  const name = ALIASES[lower] ?? lower;
  const spec = SPECS[name];
  return spec ? { name, spec } : null;
}

function cleanTitle(rest: string): string {
  const title = rest.trim();
  const wrapped = /^\[(.*)\]$/.exec(title);
  return wrapped ? wrapped[1]!.trim() : title;
}

interface Frame {
  colons: number;
  node: BlockNode | null; // null = document root
  children: TernNode[];
  buffer: string[];
}

function flush(frame: Frame): void {
  if (frame.buffer.length === 0) return;
  const text = frame.buffer.join("\n");
  frame.buffer = [];
  if (text.trim() !== "") frame.children.push({ type: "md", text });
}

export function parseTern(source: string): TernNode[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const root: Frame = { colons: Number.POSITIVE_INFINITY, node: null, children: [], buffer: [] };
  const stack: Frame[] = [root];
  let fence: { char: string; size: number } | null = null;

  for (const line of lines) {
    const top = stack[stack.length - 1]!;
    if (fence !== null) {
      top.buffer.push(line);
      const close = new RegExp(`^ {0,3}${fence.char === "`" ? "`" : "~"}{${fence.size},}[ \\t]*$`);
      if (close.test(line)) fence = null;
      continue;
    }
    const fenceOpen = FENCE.exec(line);
    if (fenceOpen) {
      fence = { char: fenceOpen[1]![0]!, size: fenceOpen[1]!.length };
      top.buffer.push(line);
      continue;
    }
    const open = OPENER.exec(line);
    const resolved = open ? resolveName(open[2]!) : null;
    if (open && resolved) {
      // `:::column R` right after an unclosed `:::column L` at the same depth starts a sibling, not a child.
      const sibling = top.node;
      if (
        sibling !== null &&
        !sibling.closed &&
        sibling.kind === resolved.spec.kind &&
        GROUP_PARENT[sibling.kind] !== undefined &&
        top.colons === open[1]!.length
      ) {
        flush(top);
        sibling.closed = true;
        stack.pop();
      }
      const parent = stack[stack.length - 1]!;
      flush(parent);
      const node: BlockNode = {
        type: "block",
        name: resolved.name,
        kind: resolved.spec.kind,
        label: resolved.spec.label ?? null,
        tone: resolved.spec.tone ?? null,
        title: cleanTitle(open[3] ?? ""),
        children: [],
        closed: false,
        implicit: false,
      };
      parent.children.push(node);
      stack.push({ colons: open[1]!.length, node, children: node.children, buffer: [] });
      continue;
    }
    const close = CLOSER.exec(line);
    if (close && stack.length > 1) {
      const colons = close[1]!.length;
      let target = -1;
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i]!.colons === colons) {
          target = i;
          break;
        }
      }
      if (target === -1) {
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i]!.colons < colons) {
            target = i;
            break;
          }
        }
      }
      if (target !== -1) {
        while (stack.length > target) {
          const frame = stack.pop()!;
          flush(frame);
          frame.node!.closed = true;
        }
        continue;
      }
    }
    top.buffer.push(line);
  }
  while (stack.length > 0) flush(stack.pop()!);
  return group(root.children, null);
}

const GROUP_PARENT: Partial<Record<BlockKind, { name: string; kind: BlockKind }>> = {
  tab: { name: "tabs", kind: "tabs" },
  column: { name: "columns", kind: "columns" },
  card: { name: "cards", kind: "cards" },
};

/** Wrap runs of `tab`/`column`/`card` found outside their parent into an implicit parent. */
function group(nodes: TernNode[], parent: BlockKind | null): TernNode[] {
  const out: TernNode[] = [];
  let run: BlockNode | null = null;
  for (const node of nodes) {
    if (node.type === "block") node.children = group(node.children, node.kind);
    const member = node.type === "block" ? GROUP_PARENT[node.kind] : undefined;
    if (node.type === "block" && member && parent !== member.kind) {
      if (run !== null && run.name === member.name) {
        run.children.push(node);
        run.closed = node.closed;
      } else {
        run = {
          type: "block",
          name: member.name,
          kind: member.kind,
          label: null,
          tone: null,
          title: "",
          children: [node],
          closed: node.closed,
          implicit: true,
        };
        out.push(run);
      }
      continue;
    }
    if (node.type === "md" && node.text.trim() === "" && run !== null) continue;
    run = null;
    out.push(node);
  }
  return out;
}

// ---------------------------------------------------------------------------
// List items, for steps / stats / tree bodies.

export interface ListItem {
  /** First line plus continuation lines, with the marker removed. */
  text: string;
  children: ListItem[];
}

const BULLET = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/;

/** Parse the Markdown lists in `source` into a nested item tree; non-list lines attach to the previous item. */
export function parseList(source: string): ListItem[] {
  const root: ListItem = { text: "", children: [] };
  const stack: { indent: number; item: ListItem }[] = [{ indent: -1, item: root }];
  for (const raw of source.split("\n")) {
    if (raw.trim() === "") continue;
    const bullet = BULLET.exec(raw);
    if (bullet) {
      const indent = bullet[1]!.replace(/\t/g, "    ").length;
      while (stack.length > 1 && stack[stack.length - 1]!.indent >= indent) stack.pop();
      const item: ListItem = { text: bullet[2]!, children: [] };
      stack[stack.length - 1]!.item.children.push(item);
      stack.push({ indent, item });
    } else if (stack.length > 1) {
      const last = stack[stack.length - 1]!.item;
      last.text += `\n${raw.trim()}`;
    } else {
      root.children.push({ text: raw.trim(), children: [] });
    }
  }
  return root.children;
}

export function blocksText(nodes: TernNode[]): string {
  return nodes.map((node) => (node.type === "md" ? node.text : blocksText(node.children))).join("\n");
}

// ---------------------------------------------------------------------------
// steps / stats item semantics (omp render.ts rules).

export type StepStatus = "done" | "failed" | "pending" | "plain";
const STEP_MARK = /^(✓|✔|\[[xX]\]|✗|✘|\[!\]|○|\[ \])\s+/;

export function parseStep(text: string): { status: StepStatus; text: string } {
  const mark = STEP_MARK.exec(text);
  if (!mark) return { status: "plain", text };
  const glyph = mark[1]!;
  const status: StepStatus = /^(✓|✔|\[[xX]\])$/.test(glyph)
    ? "done"
    : /^(✗|✘|\[!\])$/.test(glyph)
      ? "failed"
      : "pending";
  return { status, text: text.slice(mark[0].length) };
}

export interface Stat {
  label: string;
  value: string | null;
  before: string | null;
  after: string | null;
  delta: string | null;
}

const NUMBER_WITH_UNIT = /^([-+−]?\$?)([\d,]*\.?\d+)\s*([a-zA-Z%µ/]*)$/;

function numberParts(value: string): { n: number; unit: string } | null {
  const m = NUMBER_WITH_UNIT.exec(value.trim());
  if (!m) return null;
  const n = Number(m[2]!.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return { n: m[1]!.startsWith("-") || m[1]!.startsWith("−") ? -n : n, unit: m[3]! };
}

export function parseStat(text: string): Stat {
  const flat = text.replace(/\s*\n\s*/g, " ").trim();
  const split = flat.lastIndexOf(" · ");
  const value = split === -1 ? flat : flat.slice(0, split).trim();
  const label = split === -1 ? "" : flat.slice(split + 3).trim();
  const arrow = /\s(?:→|->)\s/.exec(value);
  if (!arrow) return { label, value, before: null, after: null, delta: null };
  const before = value.slice(0, arrow.index).trim();
  const after = value.slice(arrow.index + arrow[0].length).trim();
  const a = numberParts(before);
  const b = numberParts(after);
  let delta: string | null = null;
  // `412 → 388 ms`: a bare left side takes the right side's unit.
  if (a && b && (a.unit === b.unit || a.unit === "") && a.n !== 0) {
    const pct = ((b.n - a.n) / Math.abs(a.n)) * 100;
    const rounded = Math.abs(pct) >= 10 ? Math.round(pct) : Math.round(pct * 10) / 10;
    delta = `${rounded > 0 ? "+" : rounded < 0 ? "−" : "±"}${Math.abs(rounded)}%`;
  }
  return { label, value: null, before, after, delta };
}
