// Host entry: keeps Tern's window glass for the bb desktop app current on a Mac.
// Writes ~/.config/bb-glass/{glass.cjs,watch.mjs,blur.node} from the plugin's
// bundled sources and runs watch.mjs as a LaunchAgent, which loads the glass
// into bb whenever bb starts. A plugin update updates them too; turning the
// setting off removes them. Other machines (Linux servers, Macs without bb.app)
// are left untouched.
import { execFile } from "node:child_process";
import { mkdir, readFile, rm, stat, writeFile, chmod } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { hostContract } from "./contract";
import { AGENT_LABEL, GLASS_CJS, WATCH_MJS, agentPlist } from "./glass/assets";
import { BLUR_NODE_BASE64 } from "./glass/native/blur-node";

const BB_APP = "/Applications/bb.app";
const run = promisify(execFile);
const exists = (path: string) => stat(path).then(() => true, () => false);

/** Write `content` when it differs; returns whether the file changed. */
async function sync(path: string, content: string | Buffer, mode?: number): Promise<boolean> {
  const current = await readFile(path).catch(() => null);
  if (current !== null && current.equals(typeof content === "string" ? Buffer.from(content) : content)) return false;
  await writeFile(path, content);
  if (mode !== undefined) await chmod(path, mode);
  return true;
}

/** launchd can still be tearing a booted-out service down; bootstrap then fails with EIO for a moment. */
async function bootstrap(domain: string, plist: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await run("/bin/launchctl", ["bootstrap", domain, plist]);
      return;
    } catch (error) {
      if (attempt === 10) throw error;
      await sleep(200);
    }
  }
}

/** A stable node for the LaunchAgent: Homebrew's link survives upgrades, the Cellar path does not. */
async function nodePath(): Promise<string> {
  for (const candidate of ["/opt/homebrew/bin/node", "/usr/local/bin/node"]) {
    if (await exists(candidate)) return candidate;
  }
  return process.execPath;
}

/** Removes what Tern 0.5.6 and earlier installed: the "bb Glass" launcher app and its inject script. */
async function removeLauncher(home: string, glassDir: string): Promise<string[]> {
  const removed: string[] = [];
  const app = join(home, "Applications", "bb Glass.app");
  const plist = await readFile(join(app, "Contents", "Info.plist"), "utf8").catch(() => "");
  if (plist.includes(`<string>${AGENT_LABEL}</string>`)) {
    await rm(app, { recursive: true, force: true });
    removed.push("~/Applications/bb Glass.app");
  }
  for (const name of ["inject.mjs", "bb-stderr.log"]) {
    if (await exists(join(glassDir, name))) {
      await rm(join(glassDir, name), { force: true });
      removed.push(`~/.config/bb-glass/${name}`);
    }
  }
  return removed;
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    syncGlass: async ({ version, enabled }) => {
      if (process.platform !== "darwin") return { installed: false, detail: "not macOS" };

      const home = homedir();
      const glassDir = join(home, ".config", "bb-glass");
      const agentPath = join(home, "Library", "LaunchAgents", `${AGENT_LABEL}.plist`);
      const domain = `gui/${process.getuid!()}`;
      const service = `${domain}/${AGENT_LABEL}`;
      const loaded = await run("/bin/launchctl", ["print", service]).then(() => true, () => false);
      const removed = await removeLauncher(home, glassDir);

      if (!enabled || !(await exists(BB_APP))) {
        if (loaded) await run("/bin/launchctl", ["bootout", service]);
        if (await exists(agentPath)) {
          await rm(agentPath, { force: true });
          removed.push(agentPath.replace(home, "~"));
        }
        if (await exists(glassDir)) {
          await rm(glassDir, { recursive: true, force: true });
          removed.push("~/.config/bb-glass");
        }
        const why = enabled ? "bb desktop app not installed" : "glass turned off";
        return { installed: false, detail: removed.length === 0 ? why : `${why}; removed ${removed.join(", ")}` };
      }

      await mkdir(glassDir, { recursive: true });
      await mkdir(join(home, "Library", "LaunchAgents"), { recursive: true });
      const watchPath = join(glassDir, "watch.mjs");
      const changed: string[] = [];
      const files: [string, string | Buffer, number?][] = [
        [join(glassDir, "glass.cjs"), GLASS_CJS],
        [watchPath, WATCH_MJS],
        [join(glassDir, "blur.node"), Buffer.from(BLUR_NODE_BASE64, "base64"), 0o755],
        [agentPath, agentPlist(await nodePath(), watchPath, join(glassDir, "watch.err.log"))],
      ];
      for (const [path, content, mode] of files) {
        if (await sync(path, content, mode)) changed.push(path.replace(home, "~"));
      }

      // launchd reads the plist only at bootstrap; a changed watch.mjs needs a restart.
      if (!loaded) {
        await bootstrap(domain, agentPath);
      } else if (changed.some((path) => path.endsWith(".plist"))) {
        await run("/bin/launchctl", ["bootout", service]);
        await bootstrap(domain, agentPath);
      } else if (changed.some((path) => path.endsWith("watch.mjs"))) {
        await run("/bin/launchctl", ["kickstart", "-k", service]);
      }

      const notes = [...changed, ...removed.map((path) => `removed ${path}`)];
      return {
        installed: true,
        detail: notes.length === 0 ? `up to date (${version})` : `updated to ${version}: ${notes.join(", ")}`,
      };
    },
  },
});
