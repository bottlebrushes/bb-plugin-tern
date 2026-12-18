## Tern's look, inside bb

The Tern theme gives bb near-black panels, a blue accent, hairline borders and Geist type. Pick it under Settings → Appearance. The thread title and the project picker share one quiet grey with the icons, and the main panel sits on the window as a rounded card with a soft rim, the way Tern's panes do.

## See-through glass on macOS

Turn on "Install window glass on Macs" and open bb from the **bb Glass** launcher the plugin adds to `~/Applications`. The window becomes Tern's Clear glass, measured against Tern pixel for pixel:

- Your desktop shows blurred through the sidebar and title bar, and more faintly through the reading panel.
- Side panels and the terminal share the panel's glass instead of sitting on a black slab.
- Board cards, the composer, the cards above it, menus and popovers take matching translucent fills, so nothing reads as a darker box.
- The transcript fades out under the composer instead of piling up behind it.

Glass is optional and off by default. bb's own launch path is unchanged; the launcher briefly opens a local debugging port at startup and closes it.

## A sidebar that starts with your threads

Choose *Tern tiles* under Settings → Appearance → Navigation: Search, More and New thread become three large tiles above the thread list, and More holds every other destination.

A new thread opens like an omp chat in Tern: a print head sweeps down the pane printing dotted hills and bb's mark, the mark lands over the centred composer, and the hills keep drifting on a glowing horizon while dots flicker across the mark, all in its own white (black in light mode).

Every dropdown, context menu and popover takes Tern's menu styling: rounder corners, roomier rows, a hairline edge and a soft shadow.

## Replies that read like dashboards

The plugin teaches every agent a small set of blocks, and bb draws them:

- **Stat tiles** with before → after changes and percentages.
- **Step lists** with done, failed and pending marks.
- **Callouts** for notes, tips, warnings and insights; **cards**, **columns** and **tabs**; folded **details**; file **trees**.
- **Charts under tables**: bars, grouped bars, lines over time and before → after.
- **SVG figures** colored by your theme.
- **Interactive figures** for anything those can't draw: a small page run in a sandbox that can't reach the network, bb or your data. Flip to its source any time.

Agents use them only where they fit, and plain prose everywhere else. Turn the guide off with the "Teach agents Tern blocks" setting.

## Generative UI, in your theme

Agents can compose a live interface right in the reply, the way ChatGPT's Intelligent UI does: a strip of stats, a list where each item gets its own small chart, line charts with uncertainty bands and dashed targets, bars, donuts and sparklines, and sliders, toggles and choices that recompute the numbers and charts as you move them. Buttons send your pick back to the agent as your next message.

It is built on the open [OpenUI](https://www.openui.com) language: the agent writes a short OpenUI program, and Tern draws every part with its own components, so it always matches your theme. It renders as the reply streams, works offline, and loads only when a reply uses it.

## Small touches

- Images and files you attach show as numbered **#1**, **#2** pills in the composer, with thumbnails.
- A queued message shows when it will send.
- The terminal uses Tern's colors.

## Requirements

- bb 0.52 or later. No account, API key or external service.
- Window glass needs macOS and Node.js from Homebrew.
