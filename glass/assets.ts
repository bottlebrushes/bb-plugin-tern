// Files the host entry writes to ~/.config/bb-glass on a Mac. They give the bb
// desktop window Tern's glass (bb only makes windows transparent on Linux) and
// mark the page with `data-tern-glass`, which app.css keys the glass surfaces
// off. Kept as strings because the host bundle ships alone; blur.node, the
// native half, ships as base64 (glass/native/blur-node.ts).
// No backticks or ${} inside the JS sources below: they are plain JS.

/** Required inside bb's Electron main process by watch.mjs. */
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

/**
 * Run by the LaunchAgent: waits for bb to start and loads glass.cjs into it
 * before its first window opens, however bb was opened (Dock, Spotlight, an update relaunch).
 */
export const WATCH_MJS = String.raw`// Managed by the Tern bb plugin; rewritten on plugin updates.
// Run by the LaunchAgent app.bb-plugin-tern.glass. bb takes its single-instance
// lock (SingletonLock in its profile) from its main script, before any window
// exists. On that, this script sends bb SIGUSR1, which opens Node's inspector on
// 127.0.0.1:9229, loads glass.cjs, and closes the inspector again.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readlinkSync, watch } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const here = dirname(fileURLToPath(import.meta.url));
const glassModule = join(here, 'glass.cjs');
const logPath = join(here, 'glass.log');
const log = (msg) => appendFileSync(logPath, new Date().toISOString() + ' watch: ' + msg + '\n');
const BB = '/Applications/bb.app/Contents/MacOS/bb';
const profile = join(homedir(), 'Library', 'Application Support', 'bb');
const lockPath = join(profile, 'SingletonLock');
const INSPECTOR = 'http://127.0.0.1:9229/json/list';

// The lock is a symlink to "<hostname>-<pid>".
function lockedPid() {
  try {
    return Number(readlinkSync(lockPath).split('-').pop());
  } catch {
    return null;
  }
}

function isBbMain(pid) {
  try {
    const command = execFileSync('/bin/ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).trim();
    return command === BB || command.startsWith(BB + ' ');
  } catch {
    return false;
  }
}

async function inject(pid) {
  process.kill(pid, 'SIGUSR1');
  let wsUrl = null;
  for (let i = 0; i < 100 && wsUrl === null; i++) {
    try {
      wsUrl = (await (await fetch(INSPECTOR)).json())[0]?.webSocketDebuggerUrl ?? null;
    } catch {
      await sleep(50);
    }
  }
  if (wsUrl === null) throw new Error('no inspector on 127.0.0.1:9229');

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
  const evaluate = (expression) => {
    const id = nextId++;
    const reply = Promise.withResolvers();
    pending.set(id, reply.resolve);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true } }));
    return reply.promise;
  };
  try {
    const owner = (await evaluate('process.pid')).result?.result?.value;
    if (owner !== pid) throw new Error('127.0.0.1:9229 belongs to pid ' + owner);
    const result = await evaluate(
      'process.mainModule.require(' + JSON.stringify(glassModule) + "), 'ok'",
    );
    const outcome = result.result?.result?.value ?? JSON.stringify(result.result?.exceptionDetails ?? result);
    // Closing drops this session, so the reply may never arrive.
    evaluate("process.mainModule.require('node:inspector').close()");
    await sleep(300);
    return outcome;
  } finally {
    ws.close();
  }
}

let handled = null;
let busy = false;
async function check() {
  if (busy) return;
  const pid = lockedPid();
  if (pid === null || pid === handled || !isBbMain(pid)) return;
  busy = true;
  handled = pid;
  try {
    log('bb ' + pid + ': glass.cjs -> ' + (await inject(pid)));
  } catch (err) {
    log('bb ' + pid + ': ' + err.message);
  }
  busy = false;
  check();
}

mkdirSync(profile, { recursive: true });
watch(profile, (_event, name) => {
  if (name === null || name === 'SingletonLock') check();
});
check();
`;

export const AGENT_LABEL = 'app.bb-plugin-tern.glass';

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** ~/Library/LaunchAgents/app.bb-plugin-tern.glass.plist: keeps watch.mjs running. */
export function agentPlist(node: string, script: string, errorLog: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${AGENT_LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>${xml(node)}</string><string>${xml(script)}</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardErrorPath</key><string>${xml(errorLog)}</string>
</dict>
</plist>
`;
}
