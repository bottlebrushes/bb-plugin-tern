// The New thread screen's welcome: bb's mark in the text ink over the composer,
// as Tern opens an omp chat. It eases in, then a soft sheen crosses it every
// few seconds (styles.css, "welcome"). The entrance replays whenever the
// screen comes back into view.
import { useEffect, useRef, type ReactElement } from "react";

// bb's mark (bb-logo.svg in the app bundle): two interwoven b's as one
// even-odd outline, and the two seams where one passes under the other.
const MARK =
  "M243.173 132.901C209.16 110.325 161.732 109.355 117.39 127.537L138.53 49.419C143.962 29.344 132.062 8.673 111.974 3.291 91.943-2.077 71.348 9.793 65.95 29.816L8.449 243.115 8.431 243.11C-5.35 287.398 2.824 332.057 34.741 360.27 81.38 401.497 162.048 392.94 221.66 343.061 226.111 349.8 231.053 354.963 237.39 360.565 287.404 404.775 376.886 391.327 437.242 330.885 497.598 270.443 506.288 185.578 456.275 141.368 422.463 111.479 370.582 107.952 321.904 127.469L342.81 49.115C348.113 29.238 336.312 8.822 316.441 3.498 296.555-1.831 276.113 9.971 270.785 29.857L243.173 132.901ZM279.815 258.612C282.467 247.201 289.832 224.61 297.282 213.521 323.555 175.201 369.028 158.632 398.847 176.515 428.666 194.398 431.54 239.961 405.266 278.281L404.647 279.174C378.283 316.857 333.288 333.029 303.702 315.286 285.262 304.227 277.126 282.582 279.815 258.612ZM219.168 226.258C218.73 242.98 212.813 261.289 201.226 278.189L200.608 279.083C174.244 316.766 129.249 332.936 99.663 315.193 70.077 297.449 67.626 251.559 93.243 213.428 119.516 175.108 164.988 158.541 194.807 176.423 210.476 185.82 218.698 206.643 219.168 226.258Z";
const SEAMS = "M243.173 132.901 219.168 226.258M221.66 343.061C247.234 321.797 270.309 286.682 279.815 258.612";

/** Restarts the lockup's CSS animations. */
function replay(element: Element): void {
  for (const animation of element.getAnimations({ subtree: true })) {
    animation.cancel();
    animation.play();
  }
}

export function Welcome(): ReactElement {
  const ref = useRef<HTMLDivElement>(null);

  // bb keeps the New thread screen around, and it can first render while the
  // window is out of sight; play again each time the screen is seen anew.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let seen = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !seen) replay(element);
      seen = entry?.isIntersecting ?? false;
    });
    observer.observe(element);
    const onVisibility = () => {
      if (document.visibilityState === "visible" && seen) replay(element);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div ref={ref} className="tern-welcome">
      <svg className="tern-welcome-logo" viewBox="-8 -8 507 405" role="img" aria-label="bb">
        <defs>
          {/* The seams are cut out, not drawn, so the window shows through them on glass. */}
          <mask id="tern-welcome-weave" maskUnits="userSpaceOnUse" x="-8" y="-8" width="507" height="405">
            <rect x="-8" y="-8" width="507" height="405" fill="#fff" />
            <path d={SEAMS} fill="none" stroke="#000" strokeWidth="14" strokeLinecap="round" />
          </mask>
          <clipPath id="tern-welcome-shape">
            <path clipRule="evenodd" d={MARK} />
          </clipPath>
          <linearGradient id="tern-welcome-light" x1="0" y1="0" x2="1" y2="0">
            <stop className="edge" offset="0" />
            <stop className="peak" offset=".5" />
            <stop className="edge" offset="1" />
          </linearGradient>
        </defs>
        <g mask="url(#tern-welcome-weave)">
          <path className="mark" fillRule="evenodd" d={MARK} />
          <g clipPath="url(#tern-welcome-shape)">
            <rect className="sheen" x="-200" y="-40" width="170" height="480" fill="url(#tern-welcome-light)" />
          </g>
        </g>
      </svg>
    </div>
  );
}
