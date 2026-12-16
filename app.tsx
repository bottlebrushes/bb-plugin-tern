// Tern for bb — frontend.
// - Title-bar navigation (New thread, Search, ... as icons; nothing above the thread list).
// - ````tern blocks, ```chart tables and ```svg figures in assistant replies.
// - Numbered #N pills in the composer for each attached image or file.
// - A content script that keeps app.css live app-wide (Tern's figure palette,
//   block styles, glass surfaces), fills the expanded queue card's header, and
//   fades the transcript under the composer on a glass window.
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { ChartFence, SvgFence, TernFence } from "./blocks/fences";
import { InlineAttachmentTokens } from "./composer/inline-attachments";
import { EmptyNavigation, TopBar } from "./nav/topbar";
import { mountDockFade } from "./shell/dock-fade";
import { mountQueueWait } from "./shell/queue-wait";
import "./styles.css";

export default definePluginApp((app) => {
  // app.css is retained for the lifetime of a content script, which is what makes
  // the glass and figure-palette rules apply across the whole app shell.
  app.contentScripts.register({
    id: "shell",
    mount: () => {
      const unmountQueueWait = mountQueueWait();
      const unmountDockFade = mountDockFade();
      return () => {
        unmountQueueWait();
        unmountDockFade();
      };
    },
  });

  app.composer.customize({
    id: "inline-attachments",
    actions: [{ id: "attachment-tokens", component: InlineAttachmentTokens }],
  });

  app.slots.experimental_sidebarNavigation({
    id: "topbar",
    title: "Tern title bar",
    description: "New thread, Search and other destinations as icons in the title bar",
    placement: "list",
    component: EmptyNavigation,
    headerComponent: TopBar,
  });

  app.slots.experimental_codeFenceRenderer({ id: "blocks", languages: ["tern"], component: TernFence });
  app.slots.experimental_codeFenceRenderer({ id: "chart", languages: ["chart"], component: ChartFence });
  app.slots.experimental_codeFenceRenderer({ id: "svg", languages: ["svg"], component: SvgFence });
});
