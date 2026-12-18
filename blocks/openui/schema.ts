// The ```openui component catalog: names, prop schemas and descriptions. The server
// turns it into the agent's OpenUI Lang guide (instructions.ts); the app pairs each
// entry with a Tern-styled React renderer (library.tsx). No React here, so the
// server can import it. Positional arguments map to props in key order, so the order
// of each z.object is part of the language: append new props, never reorder.
import { action, createLibrary, defineComponent, defineFunction, markReactive } from "@openuidev/lang-core";
import { z } from "zod/v4";

/** Marks a prop bindable to a $variable (react-lang's reactive(), which lives there, not in lang-core). */
function reactive<T extends z.ZodType>(schema: T): T {
  markReactive(schema);
  return schema;
}

const tone = z.enum(["default", "muted", "accent", "success", "warning", "error"]);
const format = z.enum(["number", "percent", "currency"]);
/** Any component (or a plain string, shown as text). */
const node = z.any();

const Stack = defineComponent({
  name: "Stack",
  description: 'The root, and the basic layout. Children stack top to bottom ("column", the default) or side by side ("row").',
  props: z.object({
    children: z.array(node),
    direction: z.enum(["column", "row"]).optional(),
    gap: z.enum(["s", "m", "l"]).optional(),
    align: z.enum(["start", "center", "end", "stretch"]).optional(),
  }),
  component: null,
});

const Card = defineComponent({
  name: "Card",
  description: "A bordered panel that groups related content under an optional title.",
  props: z.object({ children: z.array(node), title: z.string().optional(), subtitle: z.string().optional() }),
  component: null,
});

const Grid = defineComponent({
  name: "Grid",
  description: "Equal columns that wrap on narrow screens: Stats, Cards or small charts side by side. columns: 2 to 4 (default 2).",
  props: z.object({ children: z.array(node), columns: z.number().optional() }),
  component: null,
});

const Row = defineComponent({
  name: "Row",
  description: "One entry of a Rows list: a small visual on the left (a compact chart, Stat, Badge or Sparkline), a title, a sentence or two, and an optional short note on the right.",
  props: z.object({ title: z.string(), body: z.string().optional(), media: node.optional(), note: z.string().optional() }),
  component: null,
});

const Rows = defineComponent({
  name: "Rows",
  description: "A list of Row entries separated by hairlines: walk through several items that each have a small visual.",
  props: z.object({ rows: z.array(Row.ref) }),
  component: null,
});

const Divider = defineComponent({ name: "Divider", description: "A hairline between sections.", props: z.object({}), component: null });

const Heading = defineComponent({
  name: "Heading",
  description: "A section title. level 1 to 3 (default 2).",
  props: z.object({ text: z.string(), level: z.number().optional() }),
  component: null,
});

const Text = defineComponent({
  name: "Text",
  description: "A paragraph. Inline Markdown works: **bold**, `code`, [links](https://…).",
  props: z.object({ text: z.string(), tone: tone.optional(), size: z.enum(["s", "m", "l"]).optional() }),
  component: null,
});

const Stat = defineComponent({
  name: "Stat",
  description: 'A headline number with a label, and an optional change such as "+12%" colored by tone.',
  props: z.object({ label: z.string(), value: z.union([z.string(), z.number()]), delta: z.string().optional(), tone: tone.optional() }),
  component: null,
});

const Badge = defineComponent({
  name: "Badge",
  description: "A short status label.",
  props: z.object({ text: z.string(), tone: tone.optional() }),
  component: null,
});

const Callout = defineComponent({
  name: "Callout",
  description: "Something the reader must not miss. Use sparingly.",
  props: z.object({ text: z.string(), tone: z.enum(["note", "tip", "warning", "insight"]).optional(), title: z.string().optional() }),
  component: null,
});

const Table = defineComponent({
  name: "Table",
  description: "Rows of values under column headings. Cells are strings or numbers.",
  props: z.object({ columns: z.array(z.string()), rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))) }),
  component: null,
});

const Progress = defineComponent({
  name: "Progress",
  description: "A bar filled to value out of max (default 100).",
  props: z.object({ value: z.number(), max: z.number().optional(), label: z.string().optional(), tone: tone.optional() }),
  component: null,
});

const series = z.object({
  name: z.string(),
  values: z.array(z.number()),
  dashed: z.boolean().optional(),
  low: z.array(z.number()).optional(),
  high: z.array(z.number()).optional(),
});

const LineChart = defineComponent({
  name: "LineChart",
  description:
    "Lines over an x axis. Each series: {name, values, dashed?, low?, high?}; low/high shade an uncertainty band around the line; dashed suits a reference or baseline. labels name the x points. compact: true draws a small thumbnail (for Row media or a Grid of small multiples) with only the first and last x labels.",
  props: z.object({
    series: z.array(series),
    labels: z.array(z.string()).optional(),
    compact: z.boolean().optional(),
    format: format.optional(),
    title: z.string().optional(),
  }),
  component: null,
});

const BarChart = defineComponent({
  name: "BarChart",
  description: "Bars per label, one color per series ({name, values}). Horizontal by default; vertical: true for columns. compact: true for a thumbnail.",
  props: z.object({
    labels: z.array(z.string()),
    series: z.array(z.object({ name: z.string(), values: z.array(z.number()) })),
    vertical: z.boolean().optional(),
    compact: z.boolean().optional(),
    format: format.optional(),
    title: z.string().optional(),
  }),
  component: null,
});

const Donut = defineComponent({
  name: "Donut",
  description: "Parts of a whole: segments {label, value}, with an optional center text.",
  props: z.object({ segments: z.array(z.object({ label: z.string(), value: z.number() })), center: z.string().optional() }),
  component: null,
});

const Sparkline = defineComponent({
  name: "Sparkline",
  description: "A tiny trend line with no axes, for Row media or beside a Stat.",
  props: z.object({ values: z.array(z.number()), tone: tone.optional() }),
  component: null,
});

const Slider = defineComponent({
  name: "Slider",
  description:
    'A numeric input bound to a $variable: declare $seats = 8, then Slider("seats", $seats, 1, 50). Every expression that reads $seats (text, Stat values, chart values) updates as it moves.',
  props: z.object({
    name: z.string(),
    value: reactive(z.number().optional()),
    min: z.number(),
    max: z.number(),
    step: z.number().optional(),
    label: z.string().optional(),
    format: format.optional(),
  }),
  component: null,
});

const Toggle = defineComponent({
  name: "Toggle",
  description: 'An on/off switch bound to a $variable, e.g. Toggle("annual", $annual, "Bill yearly").',
  props: z.object({ name: z.string(), value: reactive(z.boolean().optional()), label: z.string() }),
  component: null,
});

const Choice = defineComponent({
  name: "Choice",
  description: 'A segmented control bound to a $variable, e.g. Choice("view", $view, ["Week", "Month"]). Pair with ternaries to switch what shows.',
  props: z.object({ name: z.string(), value: reactive(z.string().optional()), options: z.array(z.string()), label: z.string().optional() }),
  component: null,
});

const Button = defineComponent({
  name: "Button",
  description:
    'Runs an action: @ToAssistant("…") sends the reader\'s choice back to you as their next message; @Set/@Reset change $variables; @OpenUrl("https://…") opens a link.',
  props: z.object({ label: z.string(), action: action().optional(), variant: z.enum(["primary", "secondary"]).optional() }),
  component: null,
});

export const catalog = [
  Stack, Card, Grid, Rows, Row, Divider,
  Heading, Text, Stat, Badge, Callout, Table, Progress,
  LineChart, BarChart, Donut, Sparkline,
  Slider, Toggle, Choice, Button,
];

/** @Format(value, format?, decimals?): numbers as the reader reads them ("$8,208", "45.3%", "1,284"). */
const Format = defineFunction({
  name: "Format",
  description:
    'A number as display text with thousands separators: "currency" → "$8,208", "percent" (value already in percent) → "45.3%", "number" (default) → "1,284". decimals fixes the decimal places.',
  params: z.object({ value: z.number(), format: format.optional(), decimals: z.number().optional() }),
  returns: z.string(),
  fn: ({ value, format, decimals }) => {
    // Money: whole dollars from $100 up, cents below; other numbers: up to 2 places.
    const places = decimals ?? (format === "currency" ? (Math.abs(value) >= 100 ? 0 : 2) : undefined);
    const digits = places === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: places, maximumFractionDigits: places };
    const text = Math.abs(value).toLocaleString("en-US", digits);
    const sign = value < 0 ? "−" : "";
    return format === "currency" ? `${sign}$${text}` : format === "percent" ? `${sign}${text}%` : `${sign}${text}`;
  },
});

export const functions = [Format];

export const ROOT = "Stack";

export const componentGroups = [
  { name: "Layout", components: ["Stack", "Card", "Grid", "Rows", "Row", "Divider"] },
  { name: "Content", components: ["Heading", "Text", "Stat", "Badge", "Callout", "Table", "Progress"] },
  { name: "Charts", components: ["LineChart", "BarChart", "Donut", "Sparkline"] },
  { name: "Controls", components: ["Slider", "Toggle", "Choice", "Button"] },
];

/** The schema-only library the server writes the agent's guide from. */
export const promptLibrary = createLibrary({ components: catalog, componentGroups, functions, root: ROOT });
