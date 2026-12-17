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
    if (!tile.current || !field.current) return;
    return mountIntro(field.current, tile.current);
  }, []);

  return (
    <div className="tern-welcome">
      <div ref={tile} className="tern-welcome-tile" role="img" aria-label="bb" />
      <canvas ref={field} className="tern-welcome-field" aria-hidden="true" />
    </div>
  );
}
