// Tern-style sidebar handling for the desktop layout (content script):
// - bb's sidebar toggle button is hidden (styles.css, keyed on data-tern-sidebar-drag); ⌘\ still toggles.
// - Dragging the resize handle past bb's minimum width toward the window edge closes the sidebar.
// - With the sidebar closed, a thin strip on the window's left edge drags it back open and keeps
//   resizing with the same drag.

const HANDLE = '[data-testid="app-sidebar-resize-handle"]';
const TOGGLE = '[data-sidebar="trigger"]';
const WRAPPER = '[data-collapsible][data-state][data-side="left"]';
/** Releasing the drag with the pointer left of this x closes the sidebar. */
const CLOSE_AT = 140;
/** Dragging the edge strip this far opens the sidebar. */
const OPEN_AFTER = 24;
const WIDE = "(min-width: 768px)";

function toggleSidebar(): void {
  document.querySelector<HTMLButtonElement>(TOGGLE)?.click();
}

function isCollapsed(): boolean {
  return document.querySelector(WRAPPER)?.getAttribute("data-state") === "collapsed";
}

export function mountSidebarDrag(signal: AbortSignal): () => void {
  const root = document.documentElement;
  const wide = window.matchMedia(WIDE);
  root.dataset.ternSidebarDrag = "1";

  // ---- drag the handle closed
  let closing = false;
  window.addEventListener(
    "pointerdown",
    (event) => {
      closing = event.button === 0 && wide.matches && event.target instanceof Element && event.target.closest(HANDLE) !== null;
    },
    { capture: true, signal },
  );
  window.addEventListener(
    "pointermove",
    (event) => {
      if (!closing) return;
      if (event.clientX < CLOSE_AT) root.dataset.ternSidebarClosing = "1";
      else delete root.dataset.ternSidebarClosing;
    },
    { capture: true, signal },
  );
  window.addEventListener(
    "pointerup",
    (event) => {
      if (!closing) return;
      closing = false;
      delete root.dataset.ternSidebarClosing;
      // bb commits its clamped width on this same mouseup; collapse right after.
      if (event.clientX < CLOSE_AT) requestAnimationFrame(toggleSidebar);
    },
    { capture: true, signal },
  );

  // ---- drag it back out from the window edge
  const edge = document.createElement("div");
  edge.className = "tern-sidebar-edge";
  edge.setAttribute("aria-hidden", "true");
  document.body.append(edge);
  const syncEdge = () => {
    edge.hidden = !(wide.matches && isCollapsed());
  };
  syncEdge();
  const observer = new MutationObserver(syncEdge);
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
  wide.addEventListener("change", syncEdge, { signal });

  edge.addEventListener(
    "pointerdown",
    (down) => {
      if (down.button !== 0) return;
      down.preventDefault();
      const startX = down.clientX;
      const move = (event: PointerEvent) => {
        if (event.clientX - startX < OPEN_AFTER) return;
        stop();
        toggleSidebar();
        // Hand the rest of the drag to bb's own resize handle once the sidebar is open again.
        // bb resizes by (pointer x − press x) from the saved width, so pressing "at" the saved
        // width makes the sidebar edge follow the pointer.
        let frames = 0;
        let settled = false;
        const handOff = () => {
          const handle = document.querySelector(HANDLE);
          // Wait for the expanded state to commit, then one more frame for bb's handlers to rebind.
          if ((!settled || isCollapsed() || handle === null) && ++frames < 40) {
            settled = !isCollapsed() && handle !== null;
            requestAnimationFrame(handOff);
            return;
          }
          const gap = document.querySelector<HTMLElement>('[data-sidebar="gap"]');
          const saved = gap ? Number.parseFloat(getComputedStyle(gap).getPropertyValue("--sidebar-width")) : Number.NaN;
          handle?.dispatchEvent(
            new PointerEvent("pointerdown", {
              bubbles: true,
              cancelable: true,
              button: 0,
              buttons: 1,
              isPrimary: true,
              pointerType: "mouse",
              clientX: Number.isFinite(saved) ? saved : event.clientX,
              clientY: event.clientY,
            }),
          );
        };
        requestAnimationFrame(handOff);
      };
      const stop = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", stop);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", stop);
    },
    { signal },
  );

  return () => {
    observer.disconnect();
    edge.remove();
    delete root.dataset.ternSidebarDrag;
    delete root.dataset.ternSidebarClosing;
  };
}
