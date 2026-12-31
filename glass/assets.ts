// The file the host entry writes to its data directory on a Mac. It gives the bb
// desktop window Tern's glass (bb only makes windows transparent on Linux) and
// marks the page with `data-tern-glass`, which app.css keys the glass surfaces
// off. Kept as strings because the host bundle ships alone; blur.node, the
// native half, ships as base64 (glass/native/blur-node.ts).
// No backticks or ${} below: this is plain JS.

/** Required inside bb's Electron main process by the host entry, through bb's inspector. */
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
  // A see-through window at the system corner radius gets a feathered corner
  // with a light band around the curve (macOS 26 and later); the same radius
  // set explicitly gives the crisp corner Tern's window has. Full screen goes
  // back to the system default.
  const corners = (on) => native.crispCorners(win.getNativeWindowHandle(), on);
  if (!win.isFullScreen()) corners(true);
  win.on('enter-full-screen', () => corners(false));
  win.on('leave-full-screen', () => corners(true));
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
