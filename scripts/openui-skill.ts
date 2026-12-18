// Writes skills/openui/SKILL.md, the agent's guide to ```openui blocks, from the
// component catalog (blocks/openui/schema.ts) so the guide and the renderer can't
// drift. Run after changing the catalog: npm run skill:openui
import { writeFileSync } from "node:fs";
import { promptLibrary } from "../blocks/openui/schema.ts";

// OpenUI's generated prompt assumes the whole reply is OpenUI Lang; in bb a block is
// one fence inside a normal Markdown reply, so its opening line is replaced.
const generated = promptLibrary.prompt({ bindings: true, builtinFunctions: true });
const firstLine = generated.indexOf("\n");
if (!generated.startsWith("You are an AI assistant that responds using openui-lang")) {
  throw new Error("OpenUI's prompt opening changed; update scripts/openui-skill.ts");
}

const skill = `---
name: openui
description: Write \`\`\`openui blocks in bb replies — Tern-styled layouts, stats, charts (line with bands, bars, donut, sparkline), sliders, toggles and buttons that bb renders live as the reply streams. Read before writing one.
---

# \`\`\`openui blocks

bb renders a \`\`\`openui fence in your reply as native components in the reader's theme. The block is one part of a normal Markdown reply: prose, tables and other fences can sit around it. Write OpenUI Lang inside the fence, as specified below.

Use a block when composed visuals carry the answer better than prose: small multiples of one measure, a walk through items that each need a small chart, a figure the reader should explore with a slider or a choice, or options the reader picks between with buttons. Keep it to what the content needs. NEVER rebuild what bb already shows (threads, diffs, terminals, files, child agents). Plain numbers to compare still go in a \`\`\`chart table; anything these components can't express goes in an \`\`\`interactive page.

- Interactions run in the reader's browser: sliders, toggles and choices update every expression that reads their $variable, with no round trip to you.
- @ToAssistant("…") on a Button sends that text as the reader's next message in this thread; its optional context reaches you as hidden data.
- There is no data access: no Query or Mutation. Write the values into the program.
- Charts color series in order from the theme; the first series takes the accent.

Example:

\`\`\`openui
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
\`\`\`

# OpenUI Lang reference

${generated.slice(firstLine + 1).trimStart()}
`;

writeFileSync(new URL("../skills/openui/SKILL.md", import.meta.url), skill);
console.log(`skills/openui/SKILL.md: ${skill.length} chars`);
