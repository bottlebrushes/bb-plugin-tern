// Tern for bb — frontend.
// - Title-bar navigation (New thread, Search, ... as icons; nothing above the thread list).
// - ````tern blocks, ```chart tables and ```svg figures in assistant replies.
// - A content script that keeps app.css live app-wide: Tern's figure palette,
//   block styles, and the glass surfaces used when the Mac window is see-through.
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { ChartFence, SvgFence, TernFence } from "./blocks/fences";
import { mountSidebarDrag } from "./nav/sidebar-drag";
import { EmptyNavigation, TopBar } from "./nav/topbar";
import "./styles.css";

export default definePluginApp((app) => {
  // app.css is retained for the lifetime of a content script, which is what makes
  // the glass and figure-palette rules apply across the whole app shell. The script
  // also replaces bb's sidebar toggle with drag-to-close / drag-to-open.
  app.contentScripts.register({ id: "shell", mount: ({ signal }) => mountSidebarDrag(signal) });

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
