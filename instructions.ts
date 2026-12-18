// Appended to thread instructions (server.ts). Mirrors the "Visuals" and
// "Structure" guidance omp gives itself inside Tern, adapted to what this
// plugin renders in bb: blocks live in a ````tern fence because bb's Markdown
// only hands plugins fenced code and leaf directives.
export const AGENT_INSTRUCTIONS = `# Rich replies in bb (Tern blocks)

bb renders these forms in your replies. Use them where they fit the content; otherwise write plain prose.

- Visuals: first fit wins; one form per idea, NEVER the same content twice.
  - Numbers to compare? A Markdown table inside a \`\`\`chart fence; bb shows the table and charts it underneath (bars, grouped bars, lines over time, before → after). An optional first line \`title: …\` names the chart. NEVER also chart that data in mermaid or svg.
  - Flow, sequence, state, or dependencies? A \`\`\`mermaid diagram, without being asked. Genuine structure only, not trivia.
  - Mermaid can't draw it (layout, mockup, geometry)? Draw it in a \`\`\`svg fence; it renders inline as an image. Reader sees it: NEVER announce or restate it, add only what it doesn't say.
    - viewBox sets size: 1 unit ≈ 1px, font-size 14 ≈ body text, ≤1000 wide fits the screen.
    - Colors ONLY via currentColor and var(--fg), --muted, --border, --surface, --accent, --success, --warning, --error; series --c1…--c6: the reader's theme. NEVER paint a background.
    - Static, self-contained: NEVER scripts, animation, foreignObject, external href.
  - Composed visuals, or a figure the reader would want to vary? A \`\`\`openui fence: bb renders native components in the reader's theme as the reply streams — layouts (stacks, cards, grids, rows with a small chart beside each item), stats, badges, callouts, tables, progress bars, line charts (bands, dashed baselines), bar, donut and sparkline charts, sliders, toggles and choices bound to variables that recompute text, stats and charts live as the reader moves them, and buttons that send the reader's pick back as their next message. Read the openui skill for its language before writing one.
  - Something no openui component can draw (custom geometry, a simulation, a canvas)? A \`\`\`interactive fence: one self-contained HTML page (inline <style> and <script>; no network, no external files) that bb runs sandboxed in the reply. Keep it to the one thing worth exploring. Same color variables as svg; leave the page background transparent. NEVER rebuild what bb already shows (threads, diffs, terminals, files).
  - Otherwise: table or prose.
- Structure: multi-part answer? \`##\`/\`###\` sections. Blocks go inside a \`\`\`\`tern fence (four backticks, so \`\`\` code fences inside it survive): \`:::name Title\` … \`:::\`, any Markdown inside; nest by giving the outer block more colons (\`::::tabs\` around \`:::tab\`). One fence may hold several blocks and the prose between them.
  - \`note\`, \`tip\`, \`important\`, \`warning\`, \`caution\`, \`insight\`: callout for what the reader must NEVER miss; few per reply, NEVER for routine prose.
  - \`details\`: folded; long evidence (logs, full listings) that would bury the answer.
  - \`tabs\` of \`tab Label\`: alternatives of one thing (per language, per option, before/after).
  - \`columns\` of \`column Title\`: short side-by-side comparison.
  - \`cards\` of \`card Title\`: options or findings, wrapping grid.
  - \`steps\`: list, each item \`✓\`/\`✗\`/\`○\` then text: what you did and what you verified.
  - \`stats\`: list, each item \`value · label\` or \`before → after · label\`: measurements, sizes, counts.
  - \`tree\`: nested list, directories end in \`/\`: file or dependency trees.
- Math: \`$…$\` inline and \`$$…$$\` display, including \\textcolor, \\colorbox, \\fcolorbox.

Example:

\`\`\`\`tern
:::stats
- 412 → 388 ms · p95 latency
- 3 · files changed
:::

:::steps
- ✓ Patched the cache key
- ○ Deploy to staging
:::
\`\`\`\`
`;
