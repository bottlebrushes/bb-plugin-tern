// The New thread screen's welcome: bb's mark beside its wordmark and version,
// the lockup Tern opens an omp chat with. The mark rises in, its outline
// traces, then it fills while its gradient runs through three palette hues and
// settles on the text ink (styles.css, "welcome").
import { useEffect, useState, type ReactElement } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { appContract } from "../contract";

// bb's mark (bb-logo.svg in the app bundle): two interwoven b's as one
// even-odd outline, and the two seams where one passes under the other.
const MARK =
  "M243.173 132.901C209.16 110.325 161.732 109.355 117.39 127.537L138.53 49.419C143.962 29.344 132.062 8.673 111.974 3.291 91.943-2.077 71.348 9.793 65.95 29.816L8.449 243.115 8.431 243.11C-5.35 287.398 2.824 332.057 34.741 360.27 81.38 401.497 162.048 392.94 221.66 343.061 226.111 349.8 231.053 354.963 237.39 360.565 287.404 404.775 376.886 391.327 437.242 330.885 497.598 270.443 506.288 185.578 456.275 141.368 422.463 111.479 370.582 107.952 321.904 127.469L342.81 49.115C348.113 29.238 336.312 8.822 316.441 3.498 296.555-1.831 276.113 9.971 270.785 29.857L243.173 132.901ZM279.815 258.612C282.467 247.201 289.832 224.61 297.282 213.521 323.555 175.201 369.028 158.632 398.847 176.515 428.666 194.398 431.54 239.961 405.266 278.281L404.647 279.174C378.283 316.857 333.288 333.029 303.702 315.286 285.262 304.227 277.126 282.582 279.815 258.612ZM219.168 226.258C218.73 242.98 212.813 261.289 201.226 278.189L200.608 279.083C174.244 316.766 129.249 332.936 99.663 315.193 70.077 297.449 67.626 251.559 93.243 213.428 119.516 175.108 164.988 158.541 194.807 176.423 210.476 185.82 218.698 206.643 219.168 226.258Z";
const SEAMS = "M243.173 132.901 219.168 226.258M221.66 343.061C247.234 321.797 270.309 286.682 279.815 258.612";

export function Welcome(): ReactElement {
  const rpc = useRpc<typeof appContract>();
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    rpc.call("bbVersion").then(
      ({ version }) => live && setVersion(version),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [rpc]);

  return (
    <div className="tern-welcome">
      <svg className="tern-welcome-logo" viewBox="-8 -8 507 405" aria-hidden="true">
        <defs>
          <linearGradient id="tern-welcome-ink" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="491" y2="389">
            <stop className="s0" offset="0" />
            <stop className="s1" offset=".5" />
            <stop className="s2" offset="1" />
          </linearGradient>
          {/* The seams are cut out, not drawn, so the window shows through them on glass. */}
          <mask id="tern-welcome-weave" maskUnits="userSpaceOnUse" x="-8" y="-8" width="507" height="405">
            <rect x="-8" y="-8" width="507" height="405" fill="#fff" />
            <path d={SEAMS} fill="none" stroke="#000" strokeWidth="14" strokeLinecap="round" />
          </mask>
        </defs>
        <path className="mark" fill="url(#tern-welcome-ink)" fillRule="evenodd" mask="url(#tern-welcome-weave)" d={MARK} />
        <path
          className="trace"
          fill="none"
          stroke="url(#tern-welcome-ink)"
          strokeWidth="9"
          strokeLinejoin="round"
          pathLength={1}
          d={MARK}
        />
      </svg>
      <div className="tern-welcome-mark">
        <span className="tern-welcome-wordmark">bb</span>
        {version && <span className="tern-welcome-version">v{version}</span>}
      </div>
    </div>
  );
}
