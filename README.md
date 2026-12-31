# bb-plugin-tern

Tern's look and Tern-style rich replies for bb.

![The New thread intro: a print head sweeps the pane, printing dotted hills and the bb mark, which lands over the composer](screenshots/welcome-intro.webp)

![The New thread screen on Tern's glass over the macOS wallpaper: the bb mark above the composer, hills drifting on the horizon](screenshots/welcome.jpg)

![A reply with stat tiles and a step list, on glass](screenshots/hero.jpg)

| | |
|---|---|
| ![A striped table card above a dumbbell chart](screenshots/tables.jpg) | ![A state diagram beside a see-through terminal](screenshots/checkout.jpg) |
| ![A step list beside the diff panel, both on glass](screenshots/diff.jpg) | ![Tern-style menu over a gantt chart](screenshots/menus.jpg) |
| ![Stat tiles, steps and a callout](screenshots/blocks.png) | |

![An interactive figure: a slider redraws the chart inside a sandbox that blocks network, bb's DOM and cookies](screenshots/interactive.png)

- **Tern theme** — Settings → Appearance → Tern (`plugin:tern:tern`): Tern's near-black panels, blue accent, Geist type.
- **Window glass (macOS)** — on by default (setting *Window glass on Macs*). bb only makes windows transparent on Linux, and no plugin surface runs in bb's Electron main process, so the host entry does it from the bb host daemon on each connected Mac that has the bb desktop app: it writes `glass.cjs` and `blur.node` to its plugin data directory and keeps its worker running (`experimental_retainWorker`) with a watch on bb's profile. When bb takes its single-instance lock (`SingletonLock`, taken by bb's main script before any window exists), the worker sends bb `SIGUSR1` to open Node's inspector on 127.0.0.1:9229, loads `glass.cjs`, and closes the inspector, once per bb process; each load is logged to `glass.log` in that directory. The server calls the host every minute while glass is on, which starts the watcher on plugin load and brings it back after a daemon restart; turning the setting off stops it. It also removes what Tern 0.5.7 and earlier installed (`~/.config/bb-glass`, the `app.bb-plugin-tern.glass` LaunchAgent, `~/Applications/bb Glass.app`). A bb already running when the watcher starts gets the glass at once, but its windows were created opaque, so a web page in the browser panel can still turn them black until bb restarts. The glass is Tern's "Clear" material: the window server blurs what is behind the window (radius 56, via the small native module in `glass/native`, rebuilt with `glass/native/build.sh`), and the stylesheet paints Tern's own translucent page and panel fills over it, matched to Tern's window pixel for pixel. `glass.cjs` also has bb create its main windows with Electron's `transparent` option (an accessor on `Object.prototype` that answers only for bb's main-window options, which Electron reads through the prototype chain): Chromium fixes a window's compositor as opaque or translucent at creation, and an opaque one turns the whole window black, with ghosts of earlier frames, whenever it has to flatten a frame, which an open browser tab causes. On macOS 26 and later a see-through window left at the system corner radius is clipped to a smaller, feathered corner with a light band around the curve, so `glass.cjs` sets the window's own radius (16 pt) explicitly through AppKit's private `-[NSWindow _setCornerRadius:]` (`crispCorners` in `blur.node`), which clips with the crisp corner mask opaque windows get; full screen returns to the system default.
- **Tile navigation** — Settings → Appearance → Navigation → *Tern tiles*: New thread, Search and More as three large icon tiles in one row above the thread list; More holds every other destination.
- **New thread screen** — Tern's omp welcome intro, ported from its shader (`home/intro.ts`, braille pattern) with bb's mark in place of omp's: a print head sweeps down the pane printing dotted hills and the mark, the mark lands over the composer and the rest drops out, then hills drift on a horizon through the composer while dots flicker across the solid mark, all in the mark's own tones (white to grey on dark, black on light). One WebGL canvas over the pane; the composer stays clear. It is a `homepageSection` the stylesheet lifts above the composer.
- **Rich replies** — agents are told (thread instructions) to use, and bb renders:
  - ` ````tern ` fences holding omp's `:::` blocks: `note` `tip` `important` `warning` `caution` `insight`, `details`, `tabs`/`tab`, `columns`/`column`, `cards`/`card`, `steps`, `stats`, `tree`.
  - ` ```chart ` fences: a Markdown table, shown as a table with a chart underneath (bars, grouped bars, small multiples, lines over time, before → after).
  - ` ```svg ` fences: static SVG themed through `var(--fg)`, `--muted`, `--accent`, `--c1…--c6`, shown as an image (no script, no network).
  - ` ```interactive ` fences: a self-contained page (inline CSS and JS) in an iframe sandboxed to `allow-scripts` only, with a content security policy that refuses every request, so it can't reach the network, bb's DOM, cookies or storage. It gets the same theme variables as SVG figures and grows to fit its content (up to 1,200px); a Source toggle shows the code. Agents are told to use it when the answer depends on something the reader would want to vary, and never to rebuild what bb already shows.

Settings (`bb plugin config tern`): `teachAgents` (instructions on/off), `windowGlass` (Mac file sync on/off).

## Develop

```sh
npm install
npx tsc -p .
bb plugin build        # writes dist/, which is committed so git installs need no npm
```

Release: bump `version` in package.json, build, commit, tag `vX.Y.Z`, push with tags. Installs from
`git:https://github.com/bottlebrushes/bb-plugin-tern@^0` pick it up with `bb plugin update tern`.
