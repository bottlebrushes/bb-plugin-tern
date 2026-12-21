// Tern for bb — backend.
// 1. Teaches agents (omp, Claude Code, Codex, ...) the rich-reply vocabulary this
//    plugin renders: ````tern blocks, ```chart tables, ```svg figures.
// 2. Keeps the Mac glass files current on enrolled macOS machines (see host.ts).
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { hostContract } from "./contract";
import { AGENT_INSTRUCTIONS } from "./instructions";
import pkg from "./package.json" with { type: "json" };

const SYNC_EVERY_MS = 6 * 60 * 60 * 1000;

export default async function plugin(bb: BbPluginApi) {
  const settings = bb.settings.define({
    teachAgents: {
      type: "boolean",
      label: "Teach agents Tern blocks",
      description:
        "Append the Tern rich-reply guide (blocks, charts, SVG figures) to every thread's instructions. Applies when a thread's agent session next starts.",
      default: true,
    },
    windowGlass: {
      type: "boolean",
      label: "Install window glass on Macs",
      description:
        "Give bb's window Tern's see-through glass on connected Macs that have the bb desktop app, however bb is opened. Installs ~/.config/bb-glass and a LaunchAgent; turning this off removes them.",
      default: false,
    },
  });
  const { teachAgents, windowGlass } = await settings.get();

  if (teachAgents) bb.agents.contributeInstructions(() => AGENT_INSTRUCTIONS);

  const host = bb.hosts.experimental_client({ contract: hostContract });

  async function syncGlass(signal: AbortSignal): Promise<void> {
    const hosts = await bb.sdk.hosts.list();
    for (const machine of hosts) {
      if (signal.aborted) return;
      if (machine.status !== "connected" || machine.os?.family !== "macos") continue;
      try {
        const result = await host.call(
          "syncGlass",
          { version: pkg.version, enabled: windowGlass },
          { hostId: machine.id, signal },
        );
        bb.log.info(`glass on ${machine.name}: ${result.detail}`);
      } catch (error) {
        bb.log.warn(`glass on ${machine.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  // Runs with the setting off too, so turning it off removes the glass from every Mac.
  bb.background.service("glass-sync", {
    async start(signal) {
      while (!signal.aborted) {
        await syncGlass(signal);
        const { promise, resolve } = Promise.withResolvers<void>();
        const timer = setTimeout(resolve, SYNC_EVERY_MS);
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
        await promise;
      }
    },
  });
}
