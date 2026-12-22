// Tern for bb — backend.
// 1. Teaches agents (omp, Claude Code, Codex, ...) the rich-reply vocabulary this
//    plugin renders: ````tern blocks, ```chart tables, ```svg figures.
// 2. Keeps the window-glass watcher running on connected Macs (see host.ts).
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { hostContract } from "./contract";
import { AGENT_INSTRUCTIONS } from "./instructions";

/**
 * How often to make sure each connected Mac's watcher is running. bb has no
 * host-connected event, and a daemon restart ends the worker without a
 * worker-exit event, so this is how the watcher comes back after one.
 */
const RECONCILE_EVERY_MS = 60 * 1000;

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
      label: "Window glass on Macs",
      description:
        "See-through glass for bb's window on connected Macs that have the bb desktop app. Takes full effect the next time bb starts.",
      default: true,
    },
  });
  const { teachAgents } = await settings.get();

  if (teachAgents) bb.agents.contributeInstructions(() => AGENT_INSTRUCTIONS);

  const host = bb.hosts.experimental_client({ contract: hostContract });

  const lastDetail = new Map<string, string>();

  /** Returns whether glass is on. */
  async function syncGlass(signal: AbortSignal): Promise<boolean> {
    const { windowGlass } = await settings.get();
    const hosts = await bb.sdk.hosts.list();
    for (const machine of hosts) {
      if (signal.aborted) break;
      if (machine.status !== "connected" || machine.os?.family !== "macos") continue;
      const detail = await host
        .call("syncGlass", { enabled: windowGlass }, { hostId: machine.id, signal })
        .then(
          (result) => result.detail,
          (error) => `failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      if (lastDetail.get(machine.id) === detail) continue;
      lastDetail.set(machine.id, detail);
      bb.log.info(`glass on ${machine.name}: ${detail}`);
    }
    return windowGlass;
  }

  // With glass on, reconcile every minute; with it off, tell each Mac once
  // (stopping its watcher) and wait for the setting to change.
  let wake: (() => void) | null = null;
  settings.onChange((next, prev) => {
    if (next.windowGlass !== prev.windowGlass) wake?.();
  });
  host.experimental_onWorkerExit(() => wake?.());
  bb.background.service("glass-sync", {
    async start(signal) {
      while (!signal.aborted) {
        const enabled = await syncGlass(signal);
        const { promise, resolve } = Promise.withResolvers<void>();
        wake = resolve;
        const timer = enabled ? setTimeout(resolve, RECONCILE_EVERY_MS) : undefined;
        signal.addEventListener("abort", () => resolve(), { once: true });
        await promise;
        clearTimeout(timer);
        wake = null;
      }
    },
  });
}
