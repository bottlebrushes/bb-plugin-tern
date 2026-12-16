## A darker, calmer bb

The Tern theme gives bb near-black panels, a blue accent, hairline borders and Geist type. Pick it under Settings → Appearance.

New thread, Search and the rest of the navigation move out of the sidebar into compact icons. In the desktop app they sit in the pane header beside the thread title, so the sidebar starts with your threads.

## Replies that read like dashboards

The plugin teaches every agent a small set of blocks, and bb draws them:

- **Stat tiles** with before → after changes and percentages.
- **Step lists** with done, failed and pending marks.
- **Callouts** for notes, tips, warnings and insights; **cards**, **columns** and **tabs**; folded **details**; file **trees**.
- **Charts under tables**: bars, grouped bars, lines over time and before → after.
- **SVG figures** colored by your theme.

Agents use them only where they fit, and plain prose everywhere else. Turn the guide off with the "Teach agents Tern blocks" setting.

## See-through window on macOS

Optional and off by default. Turn on "Install window glass on Macs" and the plugin writes a small launcher, bb Glass, to `~/Applications` on each connected Mac with the bb desktop app. Open bb from it and the window turns to frosted glass like Tern's: the desktop shows blurred through the sidebar and title bar, and more faintly through the reading panel. bb's own launch path is unchanged; the launcher briefly opens a local debugging port at startup and closes it.

## Requirements

- bb 0.52 or later. No account, API key or external service.
- Window glass needs macOS and Node.js from Homebrew.
