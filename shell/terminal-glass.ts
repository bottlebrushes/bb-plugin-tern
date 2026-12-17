// On a glass window bb's terminals show the panel's glass instead of a solid
// slab. xterm paints its background into its canvas unless it was created with
// allowTransparency, and bb creates it without; the option can be switched at
// runtime, so this finds each terminal's xterm instance (bb keeps it in a React
// ref, not on the DOM) and turns on transparency with a clear background.
// styles.css clears the xterm elements' own backgrounds. Off glass, or when
// the plugin unloads, each terminal gets its original options back.

interface XtermTheme {
  background?: string;
  [key: string]: unknown;
}

interface Xterm {
  options: { allowTransparency?: boolean; theme?: XtermTheme };
  buffer: unknown;
  refresh: (start: number, end: number) => void;
}

interface Hook {
  memoizedState: unknown;
  next: Hook | null;
}

interface Fiber {
  memoizedState: Hook | null;
  return: Fiber | null;
}

const XTERM = "[data-app-terminal] .xterm";
const CLEAR = "rgba(0, 0, 0, 0)";

const isXterm = (value: unknown): value is Xterm =>
  typeof value === "object" && value !== null && "options" in value && "buffer" in value &&
  typeof (value as Xterm).refresh === "function";

/** bb holds the instance in a useRef of the component that mounts the terminal. */
function findXterm(element: HTMLElement): Xterm | null {
  const host = element.parentElement;
  if (host === null) return null;
  const key = Object.keys(host).find((k) => k.startsWith("__reactFiber$"));
  if (key === undefined) return null;
  let fiber = (host as unknown as Record<string, Fiber | undefined>)[key] ?? null;
  for (let depth = 0; fiber !== null && depth < 40; fiber = fiber.return, depth++) {
    for (let hook = fiber.memoizedState, i = 0; hook !== null && typeof hook === "object" && i < 80; hook = hook.next, i++) {
      const state = hook.memoizedState as { current?: unknown } | null;
      if (isXterm(state?.current)) return state.current;
    }
  }
  return null;
}

interface Original {
  term: Xterm;
  allowTransparency: boolean | undefined;
  background: string | undefined;
}

const originals = new Map<HTMLElement, Original>();

function restore(element: HTMLElement): void {
  const original = originals.get(element);
  if (original === undefined) return;
  originals.delete(element);
  const { term } = original;
  term.options.allowTransparency = original.allowTransparency;
  term.options.theme = { ...term.options.theme, background: original.background };
}

function update(): void {
  const glass = document.documentElement.hasAttribute("data-tern-glass");
  for (const element of originals.keys()) {
    if (!glass || !element.isConnected) restore(element);
  }
  if (!glass) return;
  for (const element of document.querySelectorAll<HTMLElement>(XTERM)) {
    let original = originals.get(element);
    if (original === undefined) {
      const term = findXterm(element);
      if (term === null) continue;
      original = { term, allowTransparency: term.options.allowTransparency, background: term.options.theme?.background };
      originals.set(element, original);
    }
    const { term } = original;
    // bb sets a fresh theme when the app theme changes; keep its colors, clear the background again.
    if (term.options.theme?.background !== CLEAR) {
      original.background = term.options.theme?.background;
      term.options.theme = { ...term.options.theme, background: CLEAR };
    }
    if (term.options.allowTransparency !== true) term.options.allowTransparency = true;
  }
}

export function mountTerminalGlass(): () => void {
  let frame = 0;
  const schedule = () => {
    if (frame === 0) frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { subtree: true, childList: true });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tern-glass", "class"] });
  update();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    for (const element of [...originals.keys()]) restore(element);
  };
}
