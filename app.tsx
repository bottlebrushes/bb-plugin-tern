// Tern for bb — frontend.
// - Navigation as three large icon tiles above the thread list (New thread, Search, More).
// - ````tern blocks, ```chart tables and ```svg figures in assistant replies.
// - Numbered #N pills in the composer for each attached image or file.
// - bb's mark over the New thread composer, as Tern opens an omp chat.
// - A content script that keeps app.css live app-wide (Tern's figure palette,
//   block styles, glass surfaces), fills the expanded queue card's header, and
//   on a glass window fades the transcript under the composer and lets the
//   glass show through terminals.
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { ChartFence, SvgFence, TernFence } from "./blocks/fences";
import { InteractiveFence } from "./blocks/interactive";
import { OpenUIFence } from "./blocks/openui/fence";
import { InlineAttachmentTokens } from "./composer/inline-attachments";
import { Welcome } from "./home/welcome";
import { NavTiles } from "./nav/tiles";
import { mountDockFade } from "./shell/dock-fade";
import { mountQueueWait } from "./shell/queue-wait";
import { mountTerminalGlass } from "./shell/terminal-glass";
import "./styles.css";

export default definePluginApp((app) => {
  // app.css is retained for the lifetime of a content script, which is what makes
  // the glass and figure-palette rules apply across the whole app shell.
  app.contentScripts.register({
    id: "shell",
    mount: () => {
      const unmountQueueWait = mountQueueWait();
      const unmountDockFade = mountDockFade();
      const unmountTerminalGlass = mountTerminalGlass();
      return () => {
        unmountQueueWait();
        unmountDockFade();
        unmountTerminalGlass();
      };
    },
  });

  app.composer.customize({
    id: "inline-attachments",
    actions: [{ id: "attachment-tokens", component: InlineAttachmentTokens }],
  });

  app.slots.experimental_sidebarNavigation({
    // The id predates the tiles; it stays so saved navigation choices keep pointing here.
    id: "topbar",
    title: "Tern tiles",
    description: "New thread, Search and More as large icon tiles above the thread list",
    placement: "list",
    component: NavTiles,
  });

  // styles.css lifts this section above the composer.
  app.slots.homepageSection({ id: "welcome", title: "bb", component: Welcome });

  app.slots.experimental_codeFenceRenderer({ id: "blocks", languages: ["tern"], component: TernFence });
  app.slots.experimental_codeFenceRenderer({ id: "chart", languages: ["chart"], component: ChartFence });
  app.slots.experimental_codeFenceRenderer({ id: "svg", languages: ["svg"], component: SvgFence });
  app.slots.experimental_codeFenceRenderer({ id: "interactive", languages: ["interactive"], component: InteractiveFence });
  app.slots.experimental_codeFenceRenderer({ id: "openui", languages: ["openui"], component: OpenUIFence });
});
