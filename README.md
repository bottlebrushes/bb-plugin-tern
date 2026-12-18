# bb-plugin-tern

Tern's look and Tern-style rich replies for bb.

![The New thread intro: a print head sweeps the pane, printing dotted hills and the bb mark, which lands over the composer](screenshots/welcome-intro.webp)

![The New thread screen on Tern's glass over the macOS wallpaper: the bb mark above the composer, hills drifting on the horizon](screenshots/welcome.jpg)

![A reply with stat tiles and a step list, on glass](screenshots/hero.jpg)

![An openui block: a stats strip, rows that each pair a compact chart with a note, and a traffic slider that recomputes the projected stats](screenshots/openui.jpg)

| | |
|---|---|
| ![A striped table card above a dumbbell chart](screenshots/tables.jpg) | ![A state diagram beside a see-through terminal](screenshots/checkout.jpg) |
| ![A step list beside the diff panel, both on glass](screenshots/diff.jpg) | ![Tern-style menu over a gantt chart](screenshots/menus.jpg) |
| ![Stat tiles, steps and a callout](screenshots/blocks.png) | |

![An interactive figure: a slider redraws the chart inside a sandbox that blocks network, bb's DOM and cookies](screenshots/interactive.png)

- **Tern theme** — Settings → Appearance → Tern (`plugin:tern:tern`): Tern's near-black panels, blue accent, Geist type.
- **Window glass (macOS)** — the host entry keeps `~/.config/bb-glass` and `~/Applications/bb Glass.app` current on connected Macs that have the bb desktop app. Open bb from **bb Glass** (or a Dock tile pointing at it) for the see-through window. bb only makes windows transparent on Linux, so the launcher starts bb with a one-shot localhost inspector, loads `glass.cjs`, and closes the inspector. The glass is Tern's "Clear" material: the window server blurs what is behind the window (radius 56, via the small native module in `glass/native`, rebuilt with `glass/native/build.sh`), and the stylesheet paints Tern's own translucent page and panel fills over it, matched to Tern's window pixel for pixel.
- **Tile navigation** — Settings → Appearance → Navigation → *Tern tiles*: New thread, Search and More as three large icon tiles in one row above the thread list; More holds every other destination.
- **New thread screen** — Tern's omp welcome intro, ported from its shader (`home/intro.ts`, braille pattern) with bb's mark in place of omp's: a print head sweeps down the pane printing dotted hills and the mark, the mark lands over the composer and the rest drops out, then hills drift on a horizon through the composer while dots flicker across the solid mark, all in the mark's own tones (white to grey on dark, black on light). One WebGL canvas over the pane; the composer stays clear. It is a `homepageSection` the stylesheet lifts above the composer.
- **Rich replies** — agents are told (thread instructions) to use, and bb renders:
  - ` ````tern ` fences holding omp's `:::` blocks: `note` `tip` `important` `warning` `caution` `insight`, `details`, `tabs`/`tab`, `columns`/`column`, `cards`/`card`, `steps`, `stats`, `tree`.
  - ` ```chart ` fences: a Markdown table, shown as a table with a chart underneath (bars, grouped bars, small multiples, lines over time, before → after).
  - ` ```svg ` fences: static SVG themed through `var(--fg)`, `--muted`, `--accent`, `--c1…--c6`, shown as an image (no script, no network).
  - ` ```openui ` fences: [OpenUI Lang](https://www.openui.com/docs/openui-lang) programs, rendered as they stream by OpenUI's runtime (`@openuidev/react-lang`) with Tern's own components — the same split ChatGPT's Intelligent UI uses: the model composes, the app owns the look. The catalog (`blocks/openui/schema.ts`) has layouts (Stack, Card, Grid, Rows/Row), content (Heading, Text, Stat, Badge, Callout, Table, Progress), charts (LineChart with uncertainty bands and dashed baselines, BarChart, Donut, Sparkline; `compact` makes thumbnails for rows and small multiples), controls bound to `$variables` (Slider, Toggle, Choice) and Button, plus `@Format` for display numbers. Interactions run in the browser; `@ToAssistant` sends the reader's pick to the thread as their next message, and control positions survive scrolling. The runtime is a dynamic import, so bb fetches it only when a reply holds a block. The agent's guide is the `openui` skill (`skills/openui/SKILL.md`), generated from the catalog by `npm run skill:openui`; thread instructions only point at it.
  - ` ```interactive ` fences: a self-contained page (inline CSS and JS) in an iframe sandboxed to `allow-scripts` only, with a content security policy that refuses every request, so it can't reach the network, bb's DOM, cookies or storage. It gets the same theme variables as SVG figures and grows to fit its content (up to 1,200px); a Source toggle shows the code. Agents are told to use it for what no openui component can draw, and never to rebuild what bb already shows.

Settings (`bb plugin config tern`): `teachAgents` (instructions on/off), `windowGlass` (Mac file sync on/off).

## Develop

```sh
npm install
npx tsc -p .
npm run skill:openui   # after changing blocks/openui/schema.ts: regenerates the agents' openui guide
bb plugin build        # writes dist/, which is committed so git installs need no npm
```

Release: bump `version` in package.json, build, commit, tag `vX.Y.Z`, push with tags. Installs from
`git:https://github.com/bottlebrushes/bb-plugin-tern@^0` pick it up with `bb plugin update tern`.
