import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

/** Server → host calls. The host entry only acts on macOS machines that have the bb desktop app. */
export const hostContract = defineRpcContract({
  syncGlass: {
    /** Starts the host's watcher that loads the glass into bb as it starts; `enabled: false` stops it. */
    input: z.object({ enabled: z.boolean() }).strict(),
    output: z
      .object({
        installed: z.boolean(),
        /** Why nothing was installed, or which files changed. */
        detail: z.string(),
      })
      .strict(),
  },
});
