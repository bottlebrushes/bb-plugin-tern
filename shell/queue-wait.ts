// The queued-messages card's header reads "Queue" plus, when collapsed, the
// next message's wait ("Scheduled for 5:52 PM · in 32m"). Tern hides the
// "Queue" word, and bb moves the wait into the message row when the card is
// expanded, which left the expanded header blank. This mirrors the first
// row's wait into the expanded header (data-tern-queue-wait, drawn by
// styles.css) and keeps it current as the countdown ticks.

const HEADER = "header[data-queued-messages-mode] > button[aria-expanded]";

function sync(): void {
  for (const button of document.querySelectorAll<HTMLElement>(HEADER)) {
    const expanded = button.getAttribute("aria-expanded") === "true";
    const row = expanded ? button.closest("section")?.querySelector("[data-queued-message-row] [data-queued-message-wait]") : null;
    const wait = row?.textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (wait === "") button.removeAttribute("data-tern-queue-wait");
    else if (button.getAttribute("data-tern-queue-wait") !== wait) button.setAttribute("data-tern-queue-wait", wait);
  }
}

export function mountQueueWait(): () => void {
  let frame = 0;
  const schedule = () => {
    if (frame === 0) frame = requestAnimationFrame(() => {
      frame = 0;
      sync();
    });
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["aria-expanded"],
  });
  sync();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    for (const button of document.querySelectorAll(HEADER)) button.removeAttribute("data-tern-queue-wait");
  };
}
