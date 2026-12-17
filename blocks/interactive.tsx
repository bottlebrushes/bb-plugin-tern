// ```interactive: a small self-contained page an agent wrote (inline CSS and
// JS), run in a sandboxed frame. The frame may run scripts and nothing else: no
// same-origin access to bb (its DOM, cookies or storage), no navigation, no
// popups, and its content security policy refuses every network request. Tern's
// figure palette arrives as the same CSS variables ```svg figures use, and the
// frame grows to fit its content. While the reply streams, and on Source, the
// code shows instead.
import { useEffect, useMemo, useRef, useState } from "react";
import { experimental_useCodeTheme as useCodeTheme, type ExperimentalCodeFenceRendererProps } from "@get-bb/plugin-sdk/app";

const PALETTE = ["fg", "muted", "border", "surface", "accent", "success", "warning", "error", "c1", "c2", "c3", "c4", "c5", "c6"];
const MAX_HEIGHT = 1200;

const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:";

/** Reports the document's height to the frame's owner, which sizes the frame. */
const RESIZE_SCRIPT = `(() => {
  const post = () => parent.postMessage({ ternInteractiveHeight: Math.ceil(document.documentElement.getBoundingClientRect().height) }, "*");
  new ResizeObserver(post).observe(document.documentElement);
  addEventListener("load", post);
})();`;

function pageFor(code: string, dark: boolean): string {
  const style = getComputedStyle(document.documentElement);
  const variables = PALETTE.map((name) => `--${name}: ${style.getPropertyValue(`--tern-fig-${name}`).trim()};`).join(" ");
  const head = [
    `<meta charset="utf-8">`,
    `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
    `<style>:root { ${variables} color-scheme: ${dark ? "dark" : "light"}; }
html, body { margin: 0; background: transparent; color: var(--fg); font: 14px/1.5 Geist, -apple-system, system-ui, sans-serif; }
body { padding: 12px 14px; }</style>`,
    `<script>${RESIZE_SCRIPT}</script>`,
  ].join("");
  // The policy must come first, so it applies to every script and style the author wrote.
  if (/<head[\s>]/i.test(code)) return code.replace(/<head([^>]*)>/i, `<head$1>${head}`);
  if (/<html[\s>]/i.test(code)) return code.replace(/<html([^>]*)>/i, `<html$1><head>${head}</head>`);
  return `<!doctype html><html><head>${head}</head><body>${code}</body></html>`;
}

export function InteractiveFence({ code, status, Original }: ExperimentalCodeFenceRendererProps) {
  const { mode } = useCodeTheme();
  const [view, setView] = useState<"live" | "source">("live");
  const [height, setHeight] = useState(160);
  const frame = useRef<HTMLIFrameElement>(null);
  // Rebuilt when the palette flips light/dark; the page restarts with the new colors.
  const page = useMemo(() => (status === "streaming" ? null : pageFor(code, mode === "dark")), [code, status, mode]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const reported = (event.data as { ternInteractiveHeight?: unknown } | null)?.ternInteractiveHeight;
      if (typeof reported === "number" && Number.isFinite(reported)) setHeight(Math.min(Math.max(reported, 40), MAX_HEIGHT));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (page === null) return <Original />;
  return (
    <figure className="tern-interactive" data-view={view}>
      <div className="tern-interactive-head">
        <span className="tern-interactive-kind">interactive</span>
        <button type="button" className="tern-interactive-toggle" onClick={() => setView(view === "live" ? "source" : "live")}>
          {view === "live" ? "Source" : "Live"}
        </button>
      </div>
      {view === "live" ? (
        <iframe
          ref={frame}
          className="tern-interactive-frame"
          title="Interactive figure"
          sandbox="allow-scripts"
          srcDoc={page}
          style={{ height }}
        />
      ) : (
        <Original />
      )}
    </figure>
  );
}
