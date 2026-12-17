// On a glass window the transcript fades out under the composer dock instead of
// blurring: Chromium's backdrop blur cannot see the desktop behind a
// see-through window, so over the translucent panel it renders a band darker
// than the panel. A mask on the transcript itself lets the real panel show
// through unchanged. The mask lives in the transcript's own coordinates, so
// this keeps --tern-fade-y (the dock's top edge, in the transcript's box)
// current as it scrolls and grows; styles.css draws the fade from it.
//
// It must keep pace with the scroll: Chromium scrolls on its compositor, so
// any frame the mask trails, text slides under the translucent composer.
// Scroll events update their own scroller at once (no frame hop), and the
// property is registered non-inherited (styles.css) so each write restyles
// the transcript alone, not every message in it.

const FOOTER = "[data-scroll-footer]";
const ATTR = "data-tern-dock-fade";

function update(root: ParentNode = document): void {
  const glass = document.documentElement.hasAttribute("data-tern-glass");
  for (const footer of root.querySelectorAll<HTMLElement>(FOOTER)) {
    const transcript = footer.previousElementSibling as HTMLElement | null;
    if (transcript === null) continue;
    if (!glass) {
      transcript.removeAttribute(ATTR);
      continue;
    }
    const edge = footer.getBoundingClientRect().top - transcript.getBoundingClientRect().top;
    transcript.style.setProperty("--tern-fade-y", `${Math.round(edge)}px`);
    transcript.setAttribute(ATTR, "");
  }
}

export function mountDockFade(): () => void {
  let frame = 0;
  const schedule = () => {
    if (frame === 0) frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { subtree: true, childList: true });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tern-glass"] });
  const onScroll = (event: Event) => {
    const target = event.target;
    if (target instanceof Element) update(target);
    else schedule();
  };
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  window.addEventListener("resize", schedule);
  update();
  return () => {
    observer.disconnect();
    document.removeEventListener("scroll", onScroll, { capture: true });
    window.removeEventListener("resize", schedule);
    cancelAnimationFrame(frame);
    for (const el of document.querySelectorAll<HTMLElement>(`[${ATTR}]`)) {
      el.removeAttribute(ATTR);
      el.style.removeProperty("--tern-fade-y");
    }
  };
}
