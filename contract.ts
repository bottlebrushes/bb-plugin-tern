import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

/** Server → host calls. The host entry only acts on macOS machines that have the bb desktop app. */
export const hostContract = defineRpcContract({
  syncGlass: {
    /** `enabled: false` removes the glass files and the LaunchAgent. */
    input: z.object({ version: z.string(), enabled: z.boolean() }).strict(),
    output: z
      .object({
        installed: z.boolean(),
        /** Why nothing was installed, or which files changed. */
        detail: z.string(),
      })
      .strict(),
  },
});
