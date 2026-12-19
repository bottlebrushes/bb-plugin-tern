// The New thread screen's welcome, ported from Tern's omp welcome intro: bb's
// mark as the lockup logo over the composer, and Tern's burst, hills and
// horizon around it (home/intro.ts). The intro plays once each time the New
// thread screen opens.
import { useEffect, useRef, type ReactElement } from "react";
import { mountIntro } from "./intro";

export function Welcome(): ReactElement {
  const tile = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = field.current;
    const logo = tile.current;
    if (!canvas || !logo) return;
    // Setting up WebGL (context, shaders, the mark's texture) takes 100-200 ms of main thread on a phone: start it
    // once the New thread screen has painted and the page is idle, so it never delays the screen itself.
    let dispose: (() => void) | undefined;
    const start = () => {
      dispose = mountIntro(canvas, logo);
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(start, { timeout: 1000 });
      return () => {
        cancelIdleCallback(id);
        dispose?.();
      };
    }
    const id = setTimeout(start, 0);
    return () => {
      clearTimeout(id);
      dispose?.();
    };
  }, []);

  return (
    <div className="tern-welcome">
      <div ref={tile} className="tern-welcome-tile" role="img" aria-label="bb" />
      <canvas ref={field} className="tern-welcome-field" aria-hidden="true" />
    </div>
  );
}
