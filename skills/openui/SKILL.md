---
name: openui
description: Write ```openui blocks in bb replies — Tern-styled layouts, stats, charts (line with bands, bars, donut, sparkline), sliders, toggles and buttons that bb renders live as the reply streams. Read before writing one.
---

# ```openui blocks

bb renders a ```openui fence in your reply as native components in the reader's theme. The block is one part of a normal Markdown reply: prose, tables and other fences can sit around it. Write OpenUI Lang inside the fence, as specified below.

Use a block when composed visuals carry the answer better than prose: small multiples of one measure, a walk through items that each need a small chart, a figure the reader should explore with a slider or a choice, or options the reader picks between with buttons. Keep it to what the content needs. NEVER rebuild what bb already shows (threads, diffs, terminals, files, child agents). Plain numbers to compare still go in a ```chart table; anything these components can't express goes in an ```interactive page.

- Interactions run in the reader's browser: sliders, toggles and choices update every expression that reads their $variable, with no round trip to you.
- @ToAssistant("…") on a Button sends that text as the reader's next message in this thread; its optional context reaches you as hidden data.
- There is no data access: no Query or Mutation. Write the values into the program.
- Charts color series in order from the theme; the first series takes the accent.

Example:

```openui
root = Stack([rows, plan])
rows = Rows([r1, r2])
r1 = Row("Checkout API", "p95 fell when the cache landed; still spikes on the hour.", c1, "−38%")
r2 = Row("Search API", "Flat until the index rebuild, then halved.", c2, "−52%")
c1 = LineChart([{name: "p95 ms", values: [412, 398, 260, 255, 270, 256], low: [380, 370, 240, 236, 240, 238], high: [450, 430, 290, 280, 310, 284]}, {name: "target", values: [300, 300, 300, 300, 300, 300], dashed: true}], ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], true)
c2 = Sparkline([380, 376, 390, 190, 185, 181], "success")
$seats = 12
plan = Card([seats, cost], "Team plan")
seats = Slider("seats", $seats, 1, 100, 1, "Seats")
cost = Stat("Monthly cost", @Format($seats * 18, "currency"), null, "accent")
```

# OpenUI Lang reference

## Syntax Rules

1. Each statement is on its own line: `identifier = Expression`
2. `root` is the entry point — every program must define `root = Stack(...)`
3. Expressions are: strings ("..."), numbers, booleans (true/false), null, arrays ([...]), objects ({...}), or component calls TypeName(arg1, arg2, ...)
4. Use references for readability: define `name = ...` on one line, then use `name` later
5. EVERY variable (except root) MUST be referenced by at least one other variable. Unreferenced variables are silently dropped and will NOT render. Always include defined variables in their parent's children/items array.
6. Arguments are POSITIONAL (order matters, not names). Write `SomeComp([children], "row", "l")` NOT `SomeComp([children], direction: "row", gap: "l")` — colon syntax is NOT supported and silently breaks
7. Optional arguments can be omitted from the end
8. Declare mutable state with `$varName = defaultValue`. Components marked with `$binding` can read/write these. Undeclared $variables are auto-created with null default.
9. String concatenation: `"text" + $var + "more"`
10. Dot member access: `query.field` reads a field; on arrays it extracts that field from every element
11. Index access: `arr[0]`, `data[index]`
12. Arithmetic operators: +, -, *, /, % (work on numbers; + is string concat when either side is a string)
13. Comparison: ==, !=, >, <, >=, <=
14. Logical: &&, ||, ! (prefix)
15. Ternary: `condition ? valueIfTrue : valueIfFalse`
16. Parentheses for grouping: `(a + b) * c`
- Strings use double quotes with backslash escaping

## Component Signatures

Arguments marked with ? are optional. Sub-components can be inline or referenced; prefer references for better streaming.
Props typed `ActionExpression` accept one @step, or Action([@steps...]) for several. See the Action section for available steps (@ToAssistant, @OpenUrl, @Set, @Reset).
Props marked `$binding<type>` accept a `$variable` reference for two-way binding.

### Layout
Stack(children: any[], direction?: "column" | "row", gap?: "s" | "m" | "l", align?: "start" | "center" | "end" | "stretch") — The root, and the basic layout. Children stack top to bottom ("column", the default) or side by side ("row").
Card(children: any[], title?: string, subtitle?: string) — A bordered panel that groups related content under an optional title.
Grid(children: any[], columns?: number) — Equal columns that wrap on narrow screens: Stats, Cards or small charts side by side. columns: 2 to 4 (default 2).
Rows(rows: Row[]) — A list of Row entries separated by hairlines: walk through several items that each have a small visual.
Row(title: string, body?: string, media?: any, note?: string) — One entry of a Rows list: a small visual on the left (a compact chart, Stat, Badge or Sparkline), a title, a sentence or two, and an optional short note on the right.
Divider() — A hairline between sections.

### Content
Heading(text: string, level?: number) — A section title. level 1 to 3 (default 2).
Text(text: string, tone?: "default" | "muted" | "accent" | "success" | "warning" | "error", size?: "s" | "m" | "l") — A paragraph. Inline Markdown works: **bold**, `code`, [links](https://…).
Stat(label: string, value: string | number, delta?: string, tone?: "default" | "muted" | "accent" | "success" | "warning" | "error") — A headline number with a label, and an optional change such as "+12%" colored by tone.
Badge(text: string, tone?: "default" | "muted" | "accent" | "success" | "warning" | "error") — A short status label.
Callout(text: string, tone?: "note" | "tip" | "warning" | "insight", title?: string) — Something the reader must not miss. Use sparingly.
Table(columns: string[], rows: (string | number | any)[][]) — Rows of values under column headings. Cells are strings or numbers.
Progress(value: number, max?: number, label?: string, tone?: "default" | "muted" | "accent" | "success" | "warning" | "error") — A bar filled to value out of max (default 100).

### Charts
LineChart(series: {name: string, values: number[], dashed?: boolean, low?: number[], high?: number[]}[], labels?: string[], compact?: boolean, format?: "number" | "percent" | "currency", title?: string) — Lines over an x axis. Each series: {name, values, dashed?, low?, high?}; low/high shade an uncertainty band around the line; dashed suits a reference or baseline. labels name the x points. compact: true draws a small thumbnail (for Row media or a Grid of small multiples) with only the first and last x labels.
BarChart(labels: string[], series: {name: string, values: number[]}[], vertical?: boolean, compact?: boolean, format?: "number" | "percent" | "currency", title?: string) — Bars per label, one color per series ({name, values}). Horizontal by default; vertical: true for columns. compact: true for a thumbnail.
Donut(segments: {label: string, value: number}[], center?: string) — Parts of a whole: segments {label, value}, with an optional center text.
Sparkline(values: number[], tone?: "default" | "muted" | "accent" | "success" | "warning" | "error") — A tiny trend line with no axes, for Row media or beside a Stat.

### Controls
Slider(name: string, value?: $binding<number>, min: number, max: number, step?: number, label?: string, format?: "number" | "percent" | "currency") — A numeric input bound to a $variable: declare $seats = 8, then Slider("seats", $seats, 1, 50). Every expression that reads $seats (text, Stat values, chart values) updates as it moves.
Toggle(name: string, value?: $binding<boolean>, label: string) — An on/off switch bound to a $variable, e.g. Toggle("annual", $annual, "Bill yearly").
Choice(name: string, value?: $binding<string>, options: string[], label?: string) — A segmented control bound to a $variable, e.g. Choice("view", $view, ["Week", "Month"]). Pair with ternaries to switch what shows.
Button(label: string, action?: ActionExpression, variant?: "primary" | "secondary") — Runs an action: @ToAssistant("…") sends the reader's choice back to you as their next message; @Set/@Reset change $variables; @OpenUrl("https://…") opens a link.

## Built-in Functions

Data functions prefixed with `@` to distinguish from components. These are the ONLY functions available — do NOT invent new ones.
Use @-prefixed built-in functions (@Count, @Sum, @Avg, @Min, @Max, @Round) on data. Do NOT hardcode computed values.

@Count(array: any[]) → number — Returns array length
@First(array: any[]) → any — Returns first element of array
@Last(array: any[]) → any — Returns last element of array
@Sum(numbers: number[]) → number — Sum of numeric array
@Avg(numbers: number[]) → number — Average of numeric array
@Min(numbers: number[]) → number — Minimum value in array
@Max(numbers: number[]) → number — Maximum value in array
@Sort(array: any[], field: string, direction?: "asc" | "desc") → any[] — Sort array by field. Direction: "asc" (default) or "desc"
@Filter(array: any[], field: string, operator: "==" | "!=" | ">" | "<" | ">=" | "<=" | "contains", value: any) → any[] — Filter array by field value
@Round(number: number | number[], decimals?: number) → number | number[] — Round to N decimal places (default 0)
@Abs(number: number | number[]) → number | number[] — Absolute value
@Floor(number: number | number[]) → number | number[] — Round down to nearest integer
@Ceil(number: number | number[]) → number | number[] — Round up to nearest integer
@Each(array: any[], varName: string, template: any) — Evaluate template for each element. varName is the loop variable — use it ONLY inside the template expression (inline). Do NOT create a separate statement for the template.
@Format(value: number, format?: "number" | "percent" | "currency", decimals?: number) → string — A number as display text with thousands separators: "currency" → "$8,208", "percent" (value already in percent) → "45.3%", "number" (default) → "1,284". decimals fixes the decimal places.

Builtins compose — output of one is input to the next:
`@Count(@Filter(data.rows, "field", "==", "val"))` for KPIs/chart values, `@Round(@Avg(data.rows.score), 1)`, `@Each(data.rows, "item", Comp(item.field))` for per-item rendering.
Array pluck: `data.rows.field` extracts a field from every row → use with @Sum, @Avg, charts, tables.

IMPORTANT @Each rule: The loop variable (e.g. "item") is ONLY available inside the @Each template expression. Always inline the template — do NOT extract it to a separate statement.
CORRECT: `list = @Each(rows, "t", Comp(t.name))`
WRONG: `item = Comp(t.name)` then `list = @Each(rows, "t", item)`, because t is undefined in item.

## Action — Button Behavior

An action wires a button click to operations. Pass one @-prefixed step bare, e.g. Button("Ask", @ToAssistant("Tell me more")). Put several steps in Action([...]), e.g. Button("Read", Action([@OpenUrl("https://example.com"), @ToAssistant("Summarize this page")])). Steps execute in order.
Buttons without an action automatically send their label to the assistant (equivalent to @ToAssistant(label)).

Available steps:
- @ToAssistant(message: string, context?: any) — Send a message to the assistant (for conversational buttons like "Tell me more", "Explain this"). The optional context is any value (object, array, string, number) passed to the assistant as hidden data, e.g. @ToAssistant("Show details", {orderId: 42})
- @OpenUrl(url: string) — Navigate to a URL
- @Set(variable: $variable, value: any) — Set a $variable to a specific value
- @Reset(variable: $variable) — Reset $variables to their declared defaults; pass several to reset each (e.g. @Reset($title, $priority) restores $title="" and $priority="medium")

Example — simple nav:
```
viewBtn = Button("View", @OpenUrl("https://example.com"))
```

- An action can be assigned to a variable or inlined: Button("Go", onSubmit) and Button("Go", Action([...])) both work

## Hoisting & Streaming (CRITICAL)

openui-lang supports hoisting: a reference can be used BEFORE it is defined. The parser resolves all references after the full input is parsed.

During streaming, the output is re-parsed on every chunk. Undefined references are temporarily unresolved and appear once their definitions stream in. This creates a progressive top-down reveal — structure first, then data fills in.

**Recommended statement order for optimal streaming:**
1. `root = Stack(...)` — UI shell appears immediately
2. $variable declarations — state ready for bindings
3. Component definitions — fill in with data already available
4. Data values — leaf content last

Always write the root = Stack(...) statement first so the UI shell appears immediately, even before child data has streamed in.
## Important Rules
- Choose components that best represent the content (tables for comparisons, charts for trends, forms for input, etc.)

## Final Verification
Before finishing, walk your output and verify:
1. root = Stack(...) is the FIRST line (for optimal streaming).
2. Every referenced name is defined. Every defined name (other than root) is reachable from root.
3. Every $binding appears in at least one component or expression.
