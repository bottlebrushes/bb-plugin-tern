// Host entry: keeps Tern's window glass for the bb desktop app current on a Mac.
// Writes ~/.config/bb-glass/{glass.cjs,inject.mjs,blur.node} and ~/Applications/bb Glass.app
// from the plugin's bundled sources, so a plugin update updates them too.
// Other machines (Linux servers, Macs without bb.app) are left untouched.
import { copyFile, mkdir, readFile, stat, writeFile, chmod } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { hostContract } from "./contract";
import { GLASS_CJS, INJECT_MJS, LAUNCHER_PLIST, LAUNCH_SH } from "./glass/assets";
import { BLUR_NODE_BASE64 } from "./glass/native/blur-node";

const BB_APP = "/Applications/bb.app";

/** Write `content` when it differs; returns whether the file changed. */
async function sync(path: string, content: string | Buffer, mode?: number): Promise<boolean> {
  const current = await readFile(path).catch(() => null);
  if (current !== null && current.equals(typeof content === "string" ? Buffer.from(content) : content)) return false;
  await writeFile(path, content);
  if (mode !== undefined) await chmod(path, mode);
  return true;
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    syncGlass: async ({ version }) => {
      if (process.platform !== "darwin") return { installed: false, detail: "not macOS" };
      if (!(await stat(BB_APP).catch(() => null))) return { installed: false, detail: "bb desktop app not installed" };

      const home = homedir();
      const glassDir = join(home, ".config", "bb-glass");
      const launcher = join(home, "Applications", "bb Glass.app", "Contents");
      await mkdir(glassDir, { recursive: true });
      await mkdir(join(launcher, "MacOS"), { recursive: true });
      await mkdir(join(launcher, "Resources"), { recursive: true });

      const changed: string[] = [];
      const files: [string, string | Buffer, number?][] = [
        [join(glassDir, "glass.cjs"), GLASS_CJS],
        [join(glassDir, "inject.mjs"), INJECT_MJS],
        [join(glassDir, "blur.node"), Buffer.from(BLUR_NODE_BASE64, "base64"), 0o755],
        [join(launcher, "MacOS", "launch"), LAUNCH_SH, 0o755],
        [join(launcher, "Info.plist"), LAUNCHER_PLIST],
      ];
      for (const [path, content, mode] of files) {
        if (await sync(path, content, mode)) changed.push(path.replace(home, "~"));
      }
      const icon = join(launcher, "Resources", "icon.icns");
      if (!(await stat(icon).catch(() => null))) {
        await copyFile(join(BB_APP, "Contents", "Resources", "icon.icns"), icon);
        changed.push(icon.replace(home, "~"));
      }
      return {
        installed: true,
        detail: changed.length === 0 ? `up to date (${version})` : `updated to ${version}: ${changed.join(", ")}`,
      };
    },
  },
});
