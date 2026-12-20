// Files the host entry writes to ~/.config/bb-glass on a Mac. They give the bb
// desktop window Tern's glass (bb only makes windows transparent on Linux) and
// mark the page with `data-tern-glass`, which app.css keys the glass surfaces
// off. Kept as strings because the host bundle ships alone; blur.node, the
// native half, ships as base64 (glass/native/blur-node.ts).
// No backticks or ${} below: these are plain JS sources.

/** Required inside bb's Electron main process by inject.mjs. */
export const GLASS_CJS = String.raw`// Managed by the Tern bb plugin; rewritten on plugin updates.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

// Tern's "Clear" glass: no vibrancy material, the window server blurs what is
// behind the window at this radius, and app.css paints Tern's translucent page
// and panel over it. Matched to Tern pixel for pixel.
const native = require(path.join(__dirname, 'blur.node'));
const BLUR_RADIUS = 56;
const MARK = "document.documentElement.dataset.ternGlass = '1'";
const logPath = path.join(__dirname, 'glass.log');
const log = (msg) => fs.appendFile(logPath, new Date().toISOString() + ' ' + msg + '\n', () => {});

const state = (globalThis.__bbGlass ??= { windows: new WeakSet(), installed: false });

// bb's main windows are the only ones with custom traffic-light placement (titleBarStyle hiddenInset).
const isMainWindow = (win) => !win.isDestroyed() && !win.getParentWindow() && win.getWindowButtonPosition() != null;
const isMainWindowOptions = (options) =>
  options !== null &&
  typeof options === 'object' &&
  Object.hasOwn(options, 'titleBarStyle') &&
  options.titleBarStyle === 'hiddenInset' &&
  Object.hasOwn(options, 'trafficLightPosition');

// Chromium fixes a window's compositor as opaque or translucent when the window
// is created, and bb creates its windows opaque on a Mac. Clearing an opaque
// window afterwards holds only while Core Animation shows the page layer by
// layer; once a frame has to be flattened (an open browser tab does it), the
// compositor draws into a buffer without alpha: the whole window turns black
// and keeps ghosts of earlier frames. A window created transparent keeps alpha
// in that path too. bb's main-window options never set "transparent", and
// Electron reads window options through the prototype chain, so this accessor
// answers true for those options alone; any other object still reads
// undefined, and assigning the property still creates an own property.
function createMainWindowsTransparent() {
  Object.defineProperty(Object.prototype, 'transparent', {
    configurable: true,
    enumerable: false,
    get() {
      return isMainWindowOptions(this) ? true : undefined;
    },
    set(value) {
      if (Object(this) !== this) return;
      Object.defineProperty(this, 'transparent', { value, writable: true, enumerable: true, configurable: true });
    },
  });
}

function markPage(wc) {
  wc.executeJavaScript(MARK).catch((err) => log('mark: ' + err.message));
}

function glassify(win) {
  if (state.windows.has(win)) return;
  state.windows.add(win);
  win.setBackgroundColor('#00000000');
  const handle = win.getNativeWindowHandle();
  native.makeClear(handle);
  const error = native.setBlur(handle, BLUR_RADIUS);
  if (error !== 0) log('blur on window ' + win.id + ' failed: CGError ' + error);
  // bb repaints the window background from the page's theme-color; keep it clear.
  win.setBackgroundColor = () => {};
  // Chromium drops a covered or hidden window's rendering and repaints it on
  // return, which flashes the window non-transparent for a moment after
  // switching back to bb. Keep it rendered while out of sight. Applied again on
  // every page load: a page that loads while the window is hidden only wakes
  // when the setting is applied to it.
  win.webContents.setBackgroundThrottling(false);
  win.webContents.on('dom-ready', () => {
    win.webContents.setBackgroundThrottling(false);
    markPage(win.webContents);
  });
  if (!win.webContents.isLoading()) markPage(win.webContents);
  log('glass on window ' + win.id);
}

if (!state.installed) {
  state.installed = true;
  createMainWindowsTransparent();
  app.on('browser-window-created', (_event, win) => {
    setImmediate(() => {
      if (isMainWindow(win)) glassify(win);
    });
  });
  log('installed in bb ' + app.getVersion() + ' (electron ' + process.versions.electron + ')');
}
for (const win of BrowserWindow.getAllWindows()) {
  if (isMainWindow(win)) glassify(win);
}
`;

/** Launches bb with a one-shot localhost inspector, loads glass.cjs, closes the inspector. */
export const INJECT_MJS = String.raw`// Managed by the Tern bb plugin; rewritten on plugin updates.
// Usage: node inject.mjs   (run by "bb Glass.app"; if bb is already running it is only focused)
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, rmSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const here = dirname(fileURLToPath(import.meta.url));
const glassModule = join(here, 'glass.cjs');
const stderrPath = join(here, 'bb-stderr.log');
const logPath = join(here, 'glass.log');
const log = (msg) => appendFileSync(logPath, new Date().toISOString() + ' inject: ' + msg + '\n');

const running = spawnSync('/usr/bin/pgrep', ['-f', '^/Applications/bb\\.app/Contents/MacOS/bb( |$)']).status === 0;
if (running) {
  execFileSync('/usr/bin/open', ['-a', '/Applications/bb.app']);
  process.exit(0);
}

rmSync(stderrPath, { force: true });
execFileSync('/usr/bin/open', ['-a', '/Applications/bb.app', '--stderr', stderrPath, '--args', '--inspect=127.0.0.1:0']);

let wsUrl = null;
for (let i = 0; i < 200 && wsUrl === null; i++) {
  await sleep(100);
  try {
    wsUrl = readFileSync(stderrPath, 'utf8').match(/Debugger listening on (ws:\/\/\S+)/)?.[1] ?? null;
  } catch {}
}
if (wsUrl === null) {
  log('bb started but no inspector URL appeared; launched without glass');
  process.exit(1);
}

const ws = new WebSocket(wsUrl);
const opened = Promise.withResolvers();
ws.onopen = opened.resolve;
ws.onerror = () => opened.reject(new Error('cannot connect to ' + wsUrl));
await opened.promise;
let nextId = 1;
const pending = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  pending.get(msg.id)?.(msg);
  pending.delete(msg.id);
};
function evaluate(expression) {
  const id = nextId++;
  const reply = Promise.withResolvers();
  pending.set(id, reply.resolve);
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true } }));
  return reply.promise;
}

// Retry until bb's main module has loaded (process.mainModule set).
let result = null;
for (let i = 0; i < 100; i++) {
  result = await evaluate(
    'process.mainModule ? (process.mainModule.require(' + JSON.stringify(glassModule) + "), 'ok') : 'wait'",
  );
  if (result.result?.result?.value !== 'wait') break;
  await sleep(100);
}
const outcome = result?.result?.result?.value ?? JSON.stringify(result?.result?.exceptionDetails ?? result);
log('glass.cjs -> ' + outcome);
// Close the debug port; the reply may never arrive because closing drops this session.
evaluate("process.mainModule.require('node:inspector').close()");
await sleep(300);
ws.close();
rmSync(stderrPath, { force: true });
process.exit(outcome === 'ok' ? 0 : 1);
`;

/** Contents/MacOS/launch of "bb Glass.app". */
export const LAUNCH_SH = String.raw`#!/bin/sh
# Managed by the Tern bb plugin. Starts bb with Tern's window glass; if bb is already running, focuses it.
for node in /opt/homebrew/bin/node /usr/local/bin/node; do
  [ -x "$node" ] && exec "$node" "$HOME/.config/bb-glass/inject.mjs"
done
exec /usr/bin/open -a /Applications/bb.app
`;

export const LAUNCHER_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>bb Glass</string>
  <key>CFBundleDisplayName</key><string>bb Glass</string>
  <key>CFBundleIdentifier</key><string>app.bb-plugin-tern.glass</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
`;
