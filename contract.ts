import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

/** App → server calls. */
export const appContract = defineRpcContract({
  /** bb's version, for the New thread welcome. */
  bbVersion: {
    input: z.null(),
    output: z.object({ version: z.string() }).strict(),
  },
});

/** Server → host calls. The host entry only acts on macOS machines that have the bb desktop app. */
export const hostContract = defineRpcContract({
  syncGlass: {
    input: z.object({ version: z.string() }).strict(),
    output: z
      .object({
        installed: z.boolean(),
        /** Why nothing was installed, or which files changed. */
        detail: z.string(),
      })
      .strict(),
  },
});
