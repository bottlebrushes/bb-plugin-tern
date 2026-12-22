// Host entry: gives the bb desktop app Tern's window glass on a Mac.
// bb opens its windows in its Electron main process, which a plugin can't reach,
// so this worker stays running, watches bb's profile for bb starting, and loads
// glass.cjs into bb's main process through Node's inspector before the first
// window opens. The server keeps calling syncGlass so the watcher comes back
// after a daemon restart; turning the setting off stops it.
// Other machines (Linux servers, Macs without bb.app) are left untouched.
import { execFile } from "node:child_process";
import { watch, type FSWatcher } from "node:fs";
import { appendFile, chmod, mkdir, readFile, readlink, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { experimental_defineHostEntry, type ExperimentalHostWorkerLease } from "@get-bb/plugin-sdk/host";
import { hostContract } from "./contract";
import { GLASS_CJS } from "./glass/assets";
import { BLUR_NODE_BASE64 } from "./glass/native/blur-node";

const BB_APP = "/Applications/bb.app";
const BB_MAIN = `${BB_APP}/Contents/MacOS/bb`;
/** Where Node's inspector listens after SIGUSR1. */
const INSPECTOR = "http://127.0.0.1:9229/json/list";
const run = promisify(execFile);
const exists = (path: string) => stat(path).then(() => true, () => false);

interface Watcher {
  readonly fsWatcher: FSWatcher;
  readonly lease: ExperimentalHostWorkerLease;
  readonly dataDir: string;
  busy: boolean;
}

let watcher: Watcher | null = null;
let legacyRemoved = false;

function stopWatching(): void {
  if (watcher === null) return;
  watcher.fsWatcher.close();
  void watcher.lease.dispose();
  watcher = null;
}

/** Write `content` when it differs. */
async function sync(path: string, content: string | Buffer, mode?: number): Promise<void> {
  const current = await readFile(path).catch(() => null);
  if (current !== null && current.equals(typeof content === "string" ? Buffer.from(content) : content)) return;
  await writeFile(path, content);
  if (mode !== undefined) await chmod(path, mode);
}

/** Tern 0.5.7 and earlier installed the glass outside the plugin: a LaunchAgent, ~/.config/bb-glass and a "bb Glass" app. */
async function removeLegacyInstall(): Promise<void> {
  const home = homedir();
  const label = "app.bb-plugin-tern.glass";
  const service = `gui/${process.getuid!()}/${label}`;
  if (await run("/bin/launchctl", ["print", service]).then(() => true, () => false)) {
    await run("/bin/launchctl", ["bootout", service]);
  }
  await rm(join(home, "Library", "LaunchAgents", `${label}.plist`), { force: true });
  await rm(join(home, ".config", "bb-glass"), { recursive: true, force: true });
  const app = join(home, "Applications", "bb Glass.app");
  const plist = await readFile(join(app, "Contents", "Info.plist"), "utf8").catch(() => "");
  if (plist.includes(`<string>${label}</string>`)) await rm(app, { recursive: true, force: true });
}

/** bb's single-instance lock, a symlink to "<hostname>-<pid>", taken by bb's main script before any window exists. */
async function readLock(lockPath: string): Promise<{ target: string; pid: number } | null> {
  const target = await readlink(lockPath).catch(() => null);
  if (target === null) return null;
  const pid = Number(target.slice(target.lastIndexOf("-") + 1));
  return Number.isInteger(pid) && pid > 0 ? { target, pid } : null;
}

async function isBbMain(pid: number): Promise<boolean> {
  const command = await run("/bin/ps", ["-o", "command=", "-p", String(pid)]).then(
    ({ stdout }) => stdout.trim(),
    () => "",
  );
  return command === BB_MAIN || command.startsWith(`${BB_MAIN} `);
}

/** SIGUSR1 opens Node's inspector in bb's main process; load glass.cjs through it, then close it. */
async function inject(pid: number, glassModule: string): Promise<string> {
  process.kill(pid, "SIGUSR1");
  let wsUrl: string | null = null;
  for (let attempt = 0; attempt < 100 && wsUrl === null; attempt++) {
    try {
      const targets = (await (await fetch(INSPECTOR)).json()) as { webSocketDebuggerUrl?: string }[];
      wsUrl = targets[0]?.webSocketDebuggerUrl ?? null;
    } catch {
      await sleep(50);
    }
  }
  if (wsUrl === null) throw new Error("no inspector on 127.0.0.1:9229");

  const ws = new WebSocket(wsUrl);
  const opened = Promise.withResolvers<void>();
  ws.onopen = () => opened.resolve();
  ws.onerror = () => opened.reject(new Error(`cannot connect to ${wsUrl}`));
  await opened.promise;
  let nextId = 1;
  const pending = new Map<number, (reply: { result?: { result?: { value?: unknown }; exceptionDetails?: unknown } }) => void>();
  ws.onmessage = (event) => {
    const reply = JSON.parse(String(event.data));
    pending.get(reply.id)?.(reply);
    pending.delete(reply.id);
  };
  const evaluate = (expression: string) => {
    const id = nextId++;
    const reply = Promise.withResolvers<{ result?: { result?: { value?: unknown }; exceptionDetails?: unknown } }>();
    pending.set(id, reply.resolve);
    ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true } }));
    return reply.promise;
  };
  try {
    const owner = (await evaluate("process.pid")).result?.result?.value;
    if (owner !== pid) throw new Error(`127.0.0.1:9229 belongs to pid ${String(owner)}`);
    const reply = await evaluate(`process.mainModule.require(${JSON.stringify(glassModule)}), 'ok'`);
    const outcome = reply.result?.result?.value ?? JSON.stringify(reply.result?.exceptionDetails ?? reply);
    // Closing drops this session, so the reply may never arrive.
    void evaluate("process.mainModule.require('node:inspector').close()");
    await sleep(300);
    return String(outcome);
  } finally {
    ws.close();
  }
}

/** Load the glass into the bb holding the lock, once per bb process. */
async function check(current: Watcher, lockPath: string): Promise<void> {
  if (current.busy || watcher !== current) return;
  const lock = await readLock(lockPath);
  const injectedPath = join(current.dataDir, "injected");
  if (lock === null || lock.target === (await readFile(injectedPath, "utf8").catch(() => null))) return;
  if (!(await isBbMain(lock.pid))) return;
  current.busy = true;
  try {
    await writeFile(injectedPath, lock.target);
    const outcome = await inject(lock.pid, join(current.dataDir, "glass.cjs")).catch((error: Error) => error.message);
    await appendFile(join(current.dataDir, "glass.log"), `${new Date().toISOString()} bb ${lock.pid}: glass.cjs -> ${outcome}\n`);
  } finally {
    current.busy = false;
  }
  // The lock may have moved on (bb restarted) while this one was loading.
  await check(current, lockPath);
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    syncGlass: async ({ enabled }, context) => {
      if (process.platform !== "darwin") return { installed: false, detail: "not macOS" };
      if (!legacyRemoved) {
        await removeLegacyInstall();
        legacyRemoved = true;
      }
      if (!enabled || !(await exists(BB_APP))) {
        stopWatching();
        return { installed: false, detail: enabled ? "bb desktop app not installed" : "glass turned off" };
      }
      if (watcher !== null) return { installed: true, detail: "watching for bb" };

      const { dataDir } = context.experimental_paths;
      await mkdir(dataDir, { recursive: true });
      await sync(join(dataDir, "glass.cjs"), GLASS_CJS);
      await sync(join(dataDir, "blur.node"), Buffer.from(BLUR_NODE_BASE64, "base64"), 0o755);

      const profile = join(homedir(), "Library", "Application Support", "bb");
      const lockPath = join(profile, "SingletonLock");
      await mkdir(profile, { recursive: true });
      const current: Watcher = {
        fsWatcher: watch(profile, (_event, name) => {
          if (name === null || name === "SingletonLock") void check(current, lockPath);
        }),
        lease: context.experimental_retainWorker(),
        dataDir,
        busy: false,
      };
      watcher = current;
      context.lifecycle.signal.addEventListener("abort", stopWatching, { once: true });
      // A bb that is already running gets the glass now; its windows exist, so
      // only bb's next start creates them see-through.
      await check(current, lockPath);
      return { installed: true, detail: "watching for bb" };
    },
  },
  dispose: stopWatching,
});
