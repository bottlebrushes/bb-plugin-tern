// The New thread welcome, ported from Tern's omp welcome intro (Tern 0.9.58,
// `omp-intro()` in its stencil shaders, braille pattern, and the CSS that
// drives it). One WebGL canvas over the pane draws Tern's three layers:
//
// - burst: a print head sweeps down the pane printing hills (mirrored under
//   the horizon) and the mark large over the composer; the mark lands on the
//   lockup and every other dot drops out, shuffled (1.03s).
// - band: low braille hills over the horizon, crests half violet, drifting
//   on a 0.1s-step clock; fades in from 0.68s.
// - mark: the lockup logo, solid, with braille dots flickering across it;
//   fades in from 0.6s.
//
// plus the horizon line and haze Tern draws through the composer's middle.
// The shader functions keep Tern's names (oi_*) and constants. Changed for
// bb: omp's rectangles become bb's mark, sampled from a signed distance field
// of bb-logo.svg; the mark is solid (Tern lights its dots over a 30% fill);
// and everything takes the mark's own tones (white to grey on dark, black to
// charcoal on light) where Tern uses omp's hues. Nothing is drawn over the
// composer or its controls.

/** bb's mark (bb-logo.svg in the app bundle): two interwoven b's as one even-odd outline. */
const MARK =
  "M243.173 132.901C209.16 110.325 161.732 109.355 117.39 127.537L138.53 49.419C143.962 29.344 132.062 8.673 111.974 3.291 91.943-2.077 71.348 9.793 65.95 29.816L8.449 243.115 8.431 243.11C-5.35 287.398 2.824 332.057 34.741 360.27 81.38 401.497 162.048 392.94 221.66 343.061 226.111 349.8 231.053 354.963 237.39 360.565 287.404 404.775 376.886 391.327 437.242 330.885 497.598 270.443 506.288 185.578 456.275 141.368 422.463 111.479 370.582 107.952 321.904 127.469L342.81 49.115C348.113 29.238 336.312 8.822 316.441 3.498 296.555-1.831 276.113 9.971 270.785 29.857L243.173 132.901ZM279.815 258.612C282.467 247.201 289.832 224.61 297.282 213.521 323.555 175.201 369.028 158.632 398.847 176.515 428.666 194.398 431.54 239.961 405.266 278.281L404.647 279.174C378.283 316.857 333.288 333.029 303.702 315.286 285.262 304.227 277.126 282.582 279.815 258.612ZM219.168 226.258C218.73 242.98 212.813 261.289 201.226 278.189L200.608 279.083C174.244 316.766 129.249 332.936 99.663 315.193 70.077 297.449 67.626 251.559 93.243 213.428 119.516 175.108 164.988 158.541 194.807 176.423 210.476 185.82 218.698 206.643 219.168 226.258Z";
/** The seams where one b passes under the other; cut out of the mark. */
const SEAMS = "M243.173 132.901 219.168 226.258M221.66 343.061C247.234 321.797 270.309 286.682 279.815 258.612";
/** The logo's viewBox, in mark units: the lockup tile is this box. */
const VIEW = { x: -8, y: -8, w: 507, h: 405 };

const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uSize;      // canvas, css px
uniform float uDpr;
uniform vec2 uHorizon;   // horizon's middle, canvas css px (y down)
uniform vec4 uKeep;      // composer and its controls, canvas css px: x0 y0 x1 y1
uniform vec4 uMarkTile;  // lockup logo tile, canvas css px: x y w h
uniform float uBurstT, uBurstA, uBandT, uBandA, uMarkT, uMarkA;
uniform float uClear, uSky;
uniform vec3 uLand;      // the lockup mark's middle (px from the horizon, y up) and its tile's width
uniform float uLineA, uLineScale, uSweep;
uniform vec3 uInk, uC0, uC1, uC2, uC3, uHi;
uniform vec3 uMarkLo;    // bb's mark runs from the ink at its top left to this at its bottom right
uniform sampler2D uSdf;  // the mark's signed distance in units, over the viewBox
out vec4 outColor;

const vec2 OI_DOT = vec2(8.0, 16.0);
const vec4 VIEW = vec4(${VIEW.x.toFixed(1)}, ${VIEW.y.toFixed(1)}, ${VIEW.w.toFixed(1)}, ${VIEW.h.toFixed(1)});
// The mark's middle and height, and the box its gradient spans, in units.
const vec2 MARK_MID = vec2(${(VIEW.x + VIEW.w / 2).toFixed(1)}, ${(VIEW.y + VIEW.h / 2).toFixed(1)});
const float MARK_H = 394.0;
const vec4 MARK_BOX = vec4(0.0, -2.0, 499.0, 394.0);

struct OiFrame { float t; float px; float clear; float sky; vec2 mc; float ms; float fade; };

float oi_sat(float x) { return clamp(x, 0.0, 1.0); }
float oi_step(float a, float b, float x) { float t = oi_sat((x - a) / (b - a)); return t * t * (3.0 - 2.0 * t); }
float oi_span(float x, float a, float b) { return oi_sat((x - a) / (b - a)); }
float oi_ease_out(float x) { float y = 1.0 - oi_sat(x); return 1.0 - y * y * y; }
float oi_ease_in_out(float x) {
  float y = oi_sat(x);
  if (y < 0.5) return 4.0 * y * y * y;
  float z = 2.0 - 2.0 * y;
  return 1.0 - z * z * z * 0.5;
}
float oi_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float oi_noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = oi_hash(i);
  float b = oi_hash(i + vec2(1.0, 0.0));
  float c = oi_hash(i + vec2(0.0, 1.0));
  float d = oi_hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float oi_bayer(vec2 i) {
  ivec2 m = ivec2(i - 8.0 * floor(i / 8.0));
  int z = m.x ^ m.y;
  int v = ((z & 1) << 5) | ((m.x & 1) << 4) | ((z & 2) << 2) | ((m.x & 2) << 1) | ((z & 4) >> 1) | ((m.x & 4) >> 2);
  return (float(v) + 0.5) / 64.0;
}
vec3 oi_pal(float x) {
  float y = fract(x) * 4.0;
  if (y < 1.0) return mix(uC0, uC1, y);
  if (y < 2.0) return mix(uC1, uC2, y - 1.0);
  if (y < 3.0) return mix(uC2, uC3, y - 2.0);
  return mix(uC3, uC0, y - 3.0);
}
vec2 oi_unit(OiFrame f, vec2 q) { return vec2(q.x - f.mc.x, f.mc.y - q.y) / f.ms + MARK_MID; }
// bb's mark: signed distance in units, from the field over the viewBox.
float bb_sd(vec2 u) {
  vec2 uv = (u - VIEW.xy) / VIEW.zw;
  vec2 cl = clamp(uv, 0.0, 1.0);
  return texture(uSdf, cl).r + length((uv - cl) * VIEW.zw);
}
float oi_mark_sd(OiFrame f, vec2 q) { return bb_sd(oi_unit(f, q)) * f.ms; }
float oi_mark_in(OiFrame f, vec2 q) { return bb_sd(oi_unit(f, q)) < 0.0 ? 1.0 : 0.0; }
// bb's mark keeps its own colouring, white to soft grey from its top left,
// where omp's runs through omp's hues.
vec3 oi_mark_color(OiFrame f, vec2 q) {
  vec2 u = oi_unit(f, q);
  float g = oi_sat(((u.x - MARK_BOX.x) / MARK_BOX.z + (u.y - MARK_BOX.y) / MARK_BOX.w) * 0.5);
  return mix(uInk, uMarkLo, g);
}
float oi_cover(float d, float px) { return oi_sat(0.5 - d / px); }

float oi_ridge(float x, float t, float k) {
  float sc = 280.0 - 60.0 * k;
  float w = exp2(k);
  float peak = 1.0 - abs(2.0 * oi_noise(vec2(x / sc - t * 0.06 * w, 3.0 + 11.0 * k)) - 1.0);
  float rough = oi_noise(vec2(x / (0.25 * sc) - t * 0.2 * w, 7.0 + 11.0 * k));
  float base = k < 0.5 ? 190.0 : (k < 1.5 ? 95.0 : 20.0);
  float amp = k < 0.5 ? 190.0 : (k < 1.5 ? 150.0 : 110.0);
  return base + amp * (peak * peak * 0.85 + rough * 0.15);
}
vec2 oi_hills(float x, float y, float t, float ch) {
  float crest = oi_ridge(x, t, 2.0);
  float dense = 0.62;
  if (y >= crest) { crest = oi_ridge(x, t, 1.0); dense = 0.36; }
  if (y >= crest) { crest = oi_ridge(x, t, 0.0); dense = 0.18; }
  if (y >= crest) return vec2(0.0);
  float depth = crest - y;
  if (depth < 0.36 * ch) return vec2(1.0, 1.0);
  return vec2(dense * mix(1.0, 0.45, oi_sat(depth / 60.0)), 0.0);
}
float oi_sky(vec2 q) { return oi_sat(1.0 - length(q / vec2(700.0, 300.0))) * step(0.0, q.y); }

vec4 oi_burst_braille(OiFrame f, vec2 q) {
  float t = f.t;
  vec2 s = OI_DOT;
  vec2 ci = floor(q / s);
  vec2 gq = q - ci * s;
  float cx = gq.x > 0.5 * s.x ? 1.0 : 0.0;
  float ry = clamp(floor(gq.y / (0.25 * s.y)), 0.0, 3.0);
  vec2 pq = ci * s + vec2((0.3 + 0.4 * cx) * s.x, (0.17 + 0.22 * ry) * s.y);
  vec2 lat = vec2(2.0 * ci.x + cx, 4.0 * ci.y + ry);
  float hd = oi_hash(lat * 0.73 + 1.7);
  float head = f.sky + 30.0 - 1900.0 * t;
  bool below = pq.y < 0.0;
  vec2 hl = oi_hills(pq.x, abs(pq.y), t, s.y);
  float on = hl.y > 0.0 ? (below ? step(0.5, hd) : 1.0) : step(oi_bayer(lat), hl.x * (below ? 0.4 : 1.0));
  vec3 col = uInk;
  float a = below ? 0.3 : 0.55;
  if (hl.y > 0.0) {
    col = mix(uInk, oi_pal(pq.x / 1400.0 + 0.6), 0.55);
    a = below ? 0.4 : 0.8;
  }
  float li = oi_mark_in(f, pq);
  bool mark = li > 0.0 && f.fade < 1.0;
  if (mark) {
    on = 1.0;
    col = oi_mark_color(f, pq);
    a = li * (1.0 - f.fade);
  } else if (f.fade < 1.0 && oi_mark_sd(f, pq) < 7.0) {
    on = 0.0;
  }
  float life = mark ? 1.0 : oi_sat((0.92 + 0.42 * hd - t) / 0.12);
  float cov = oi_cover(length(q - pq) - 1.2 * life, f.px) * life;
  vec4 c = vec4(col, 1.0) * a * on * cov * step(head, pq.y);
  float z = (head - q.y) / 2.2;
  float line = (exp(-z * z) * 0.9 + exp(-max(q.y - head, 0.0) / 36.0) * step(head, q.y) * 0.12)
    * (1.0 - oi_step(0.42, 0.52, t));
  vec4 hc = vec4(oi_pal(q.x / 1300.0 + t), 1.0) * line;
  return hc + c * (1.0 - hc.a);
}

vec4 oi_band_braille(OiFrame f, vec2 q) {
  vec2 s = OI_DOT;
  vec2 ci = floor(q / s);
  vec2 gq = q - ci * s;
  float cx = gq.x > 0.5 * s.x ? 1.0 : 0.0;
  float ry = clamp(floor(gq.y / (0.25 * s.y)), 0.0, 3.0);
  vec2 pq = ci * s + vec2((0.3 + 0.4 * cx) * s.x, (0.17 + 0.22 * ry) * s.y);
  vec2 lat = vec2(2.0 * ci.x + cx, 4.0 * ci.y + ry);
  float sky = oi_sky(pq);
  if (sky <= 0.0) return vec4(0.0);
  vec2 hl = oi_hills(pq.x, pq.y * 2.4, f.t, s.y * 2.4);
  bool crest = hl.y > 0.0;
  float on = crest ? 1.0 : step(oi_bayer(lat), hl.x);
  vec3 col = crest ? mix(uInk, uC1, 0.5) : uInk;
  float a = crest ? 0.6 : 0.4;
  return vec4(col, 1.0) * a * sky * on * oi_cover(length(q - pq) - 1.0, f.px);
}

vec4 oi_mark(OiFrame f, vec2 p) {
  vec2 q = vec2(p.x, -p.y);
  vec2 u = oi_unit(f, q);
  float k = f.ms / f.px;
  float cov = oi_sat(0.5 - bb_sd(u) * k);
  if (cov <= 0.0) return vec4(0.0);
  vec2 c = floor(p / 2.4);
  vec2 o = p - (c + 0.5) * 2.4;
  float lit = step(0.45, oi_noise(c * 0.6 + vec2(f.t * 3.0, 0.0)));
  float m = 0.85 + 0.15 * lit * oi_cover(length(o) - 0.75, f.px);
  return vec4(oi_mark_color(f, q), 1.0) * m * cov;
}

// Tern's horizon under the composer: a violet haze and a 1px line,
// data-3 → data-7 → data-4 → a2 across the pane, with a highlight that
// sweeps along it once.
vec4 horizon(vec2 css) {
  if (uLineA <= 0.0) return vec4(0.0);
  float x = (css.x - uSize.x * 0.5) / max(uLineScale, 1e-3) / uSize.x + 0.5;
  if (x < 0.0 || x > 1.0) return vec4(0.0);
  float dy = css.y - (uHorizon.y - 5.0);
  vec2 e = vec2((x - 0.5) / 0.5, dy / 14.0);
  vec4 haze = vec4(uC1, 1.0) * 0.3 * oi_sat(1.0 - length(e));
  vec3 lc;
  float la;
  if (x < 0.26) { lc = uC0; la = x / 0.26; }
  else if (x < 0.42) { lc = mix(uC0, uC1, (x - 0.26) / 0.16); la = 1.0; }
  else if (x < 0.58) { lc = mix(uC1, uC2, (x - 0.42) / 0.16); la = 1.0; }
  else if (x < 0.74) { lc = mix(uC2, uC3, (x - 0.58) / 0.16); la = 1.0; }
  else { lc = uC3; la = (1.0 - x) / 0.26; }
  float sx = (x - uSweep) / 0.22;
  float hi = sx >= 0.0 && sx <= 1.0 ? 1.0 - abs(2.0 * sx - 1.0) : 0.0;
  float on = step(abs(dy) , 0.5);
  vec4 line = vec4(mix(lc, uHi, hi), 1.0) * max(la, hi) * on;
  return (line + haze * (1.0 - line.a)) * uLineA;
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  if (css.x >= uKeep.x && css.x <= uKeep.z && css.y >= uKeep.y && css.y <= uKeep.w) {
    outColor = vec4(0.0);
    return;
  }
  vec2 q = vec2(css.x - uHorizon.x, uHorizon.y - css.y);
  float px = 1.0 / uDpr;
  vec4 c = horizon(css);

  // The band: a tile 300px tall standing on the horizon.
  if (uBandA > 0.0 && q.y >= 0.0 && q.y <= 300.0) {
    OiFrame f = OiFrame(uBandT, px, uClear, uSky, vec2(0.0), 1.0, 1.0);
    vec4 b = oi_band_braille(f, q) * uBandA;
    c = b + c * (1.0 - b.a);
  }

  // The burst: the mark starts large over the composer, then lands on the lockup's.
  if (uBurstA > 0.0) {
    float small = max(uLand.z, 1.0) / VIEW.z;
    float room = max(uSky - uClear, 30.0 * small);
    float big = clamp(0.7 * room / MARK_H, small, 240.0 / MARK_H);
    float k = oi_ease_in_out(oi_span(uBurstT, 0.85, 1.3));
    OiFrame f = OiFrame(uBurstT, px, uClear, uSky, mix(vec2(0.0, uClear + 0.45 * room), uLand.xy, k),
      big * pow(small / big, k), oi_ease_out(oi_span(uBurstT, 1.15, 1.45)));
    vec4 b = oi_burst_braille(f, q) * uBurstA;
    c = b + c * (1.0 - b.a);
  }

  // The lockup logo tile: the mark at its middle.
  vec2 lp = css - uMarkTile.xy;
  if (uMarkA > 0.0 && lp.x >= 0.0 && lp.y >= 0.0 && lp.x <= uMarkTile.z && lp.y <= uMarkTile.w) {
    OiFrame f = OiFrame(uMarkT, px, 0.0, 0.0, vec2(0.0), uMarkTile.z / VIEW.z, 0.0);
    vec4 m = oi_mark(f, lp - 0.5 * uMarkTile.zw) * uMarkA;
    c = m + c * (1.0 - m.a);
  }
  outColor = clamp(c, 0.0, 1.0);
}`;

/** Squared Euclidean distance transform along one line (Felzenszwalb & Huttenlocher). */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = Number.NEGATIVE_INFINITY;
  z[1] = Number.POSITIVE_INFINITY;
  for (let q = 1; q < n; q++) {
    let s: number;
    for (;;) {
      const r = v[k] ?? 0;
      s = ((f[q] ?? 0) + q * q - ((f[r] ?? 0) + r * r)) / (2 * q - 2 * r);
      if (s > (z[k] ?? 0)) break;
      k--;
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Number.POSITIVE_INFINITY;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] ?? 0) < q) k++;
    const r = v[k] ?? 0;
    d[q] = (q - r) * (q - r) + (f[r] ?? 0);
  }
}

/** Distances from every cell to the nearest cell where `seed` is true. */
function edt(seed: Uint8Array, w: number, h: number): Float64Array {
  const big = 1e20;
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = seed[i] ? 0 : big;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x] ?? big;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y] ?? big;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x] ?? big;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = Math.sqrt(d[x] ?? big);
  }
  return grid;
}

/** bb's mark as a signed distance field over the viewBox, one texel per unit (negative inside). */
// The mark's distance field is the same on every New thread screen; computing it (two distance transforms over the
// whole view) took over 100 ms of main thread per screen on a phone.
let markFieldCache: Float32Array | null = null;
function markField(): Float32Array {
  markFieldCache ??= computeMarkField();
  return markFieldCache;
}

function computeMarkField(): Float32Array {
  const { w, h } = VIEW;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const field = new Float32Array(w * h).fill(1e3);
  if (!ctx) return field;
  ctx.translate(-VIEW.x, -VIEW.y);
  ctx.fill(new Path2D(MARK), "evenodd");
  // A hairline where one b passes under the other: 4 units (about 1.3px at
  // the lockup's size), cut square so it reads as a break, not a stroke.
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineWidth = 4;
  ctx.lineCap = "butt";
  ctx.stroke(new Path2D(SEAMS));
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const inside = new Uint8Array(w * h);
  const outside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const on = (pixels[i * 4 + 3] ?? 0) > 127;
    inside[i] = on ? 1 : 0;
    outside[i] = on ? 0 : 1;
  }
  const toInside = edt(inside, w, h);
  const toOutside = edt(outside, w, h);
  for (let i = 0; i < w * h; i++) {
    field[i] = inside[i] ? -((toOutside[i] ?? 0) - 0.5) : (toInside[i] ?? 0) - 0.5;
  }
  return field;
}

/** CSS `cubic-bezier(x1, y1, x2, y2)` at `t`. */
function bezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < t) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}
/** Tern's `--out` and `--ease`. */
const out = (t: number) => bezier(0.16, 1, 0.3, 1, t);
const ease = (t: number) => bezier(0.2, 0.7, 0.2, 1, t);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** The CSS clocks of Tern's layers, `s` seconds after the welcome opens. */
function clocks(s: number, paused: number) {
  // rd-burst 1.03s linear: -stencil-time 0 → 1.52s at 77.67%, → 1.75s; rd-gone from 0.9s over 0.15s.
  const burstT = s < 0.8 ? (s / 0.8) * 1.52 : Math.min(1.75, 1.52 + ((s - 0.8) / 0.23) * 0.23);
  const burstA = s < 0.9 ? 1 : clamp01(1 - (s - 0.9) / 0.15);
  // rd-intro-clock: real time in 0.1s steps, held while the window is unfocused.
  const stepped = Math.floor(paused * 10) / 10;
  return {
    burstT,
    burstA,
    // band: rd-fade-in 0.6s var(--out) 0.68s
    bandA: out(clamp01((s - 0.68) / 0.6)),
    bandT: stepped,
    // logo: rd-fade-in 0.16s linear 0.6s
    markA: clamp01((s - 0.6) / 0.16),
    markT: stepped,
    // horizon: rd-horizon 1.1s var(--out); its highlight rd-sweep 1.8s var(--ease) 0.5s, -40% → 140%
    lineA: out(clamp01(s / 1.1)),
    lineScale: out(clamp01(s / 1.1)),
    sweep: 0.78 * (-0.4 + 1.8 * ease(clamp01((s - 0.5) / 1.8))),
  };
}

function parseRgb(value: string, fallback: readonly [number, number, number]): [number, number, number] {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return [...fallback];
  probe.fillStyle = "#000";
  probe.fillStyle = value || "#000";
  const hex = /^#([0-9a-f]{6})$/i.exec(probe.fillStyle);
  if (!hex) return [...fallback];
  const n = Number.parseInt(hex[1] ?? "0", 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Plays the welcome on `canvas` (fixed over the pane) around `tile` (the
 * lockup logo's place in the layout). Returns `dispose`.
 */
export function mountIntro(canvas: HTMLCanvasElement, tile: HTMLElement): () => void {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
  if (!gl) return () => {};

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("tern welcome: no shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "compile");
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link");
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, VIEW.w, VIEW.h, 0, gl.RED, gl.FLOAT, markField());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const u = (name: string) => gl.getUniformLocation(program, name);
  const loc = {
    size: u("uSize"), dpr: u("uDpr"), horizon: u("uHorizon"), keep: u("uKeep"), markTile: u("uMarkTile"),
    burstT: u("uBurstT"), burstA: u("uBurstA"), bandT: u("uBandT"), bandA: u("uBandA"), markT: u("uMarkT"),
    markA: u("uMarkA"), clear: u("uClear"), sky: u("uSky"), land: u("uLand"), lineA: u("uLineA"),
    lineScale: u("uLineScale"), sweep: u("uSweep"), ink: u("uInk"), c0: u("uC0"), c1: u("uC1"), c2: u("uC2"),
    c3: u("uC3"), hi: u("uHi"), markLo: u("uMarkLo"), sdf: u("uSdf"),
  };
  gl.uniform1i(loc.sdf, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let opened = performance.now();
  // The stepped clock only runs while the window has focus, as Tern pauses it.
  let clock = 0;
  let lastTick = opened;
  let frame = 0;
  let visible = false;
  let lastStep = -1;

  function geometry() {
    const home = tile.closest('[data-testid="root-compose-compact-home"]');
    const pane = home?.parentElement?.parentElement ?? home;
    const composer = home?.querySelector("[data-promptbox]");
    if (!home || !pane || !composer) return null;
    return {
      pane: pane.getBoundingClientRect(),
      composer: composer.getBoundingClientRect(),
      home: home.getBoundingClientRect(),
      tile: tile.getBoundingClientRect(),
    };
  }

  function draw(now: number) {
    const g = geometry();
    if (!g || !gl) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(g.pane.width));
    const h = Math.max(1, Math.round(g.pane.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    Object.assign(canvas.style, { left: `${g.pane.left}px`, top: `${g.pane.top}px`, width: `${w}px`, height: `${h}px` });
    gl.viewport(0, 0, canvas.width, canvas.height);

    const s = still.matches ? 10 : (now - opened) / 1000;
    const k = clocks(s, clock);
    const hx = g.composer.left + g.composer.width / 2 - g.pane.left;
    const hy = g.composer.top + g.composer.height / 2 - g.pane.top;
    const tileX = g.tile.left - g.pane.left;
    const tileY = g.tile.top - g.pane.top;

    gl.uniform2f(loc.size, w, h);
    gl.uniform1f(loc.dpr, dpr);
    gl.uniform2f(loc.horizon, hx, hy);
    gl.uniform4f(
      loc.keep,
      g.composer.left - g.pane.left - 2,
      g.composer.top - g.pane.top - 2,
      g.composer.right - g.pane.left + 2,
      g.home.bottom - g.pane.top,
    );
    gl.uniform4f(loc.markTile, tileX, tileY, g.tile.width, g.tile.height);
    gl.uniform1f(loc.burstT, k.burstT);
    gl.uniform1f(loc.burstA, still.matches ? 0 : k.burstA);
    gl.uniform1f(loc.bandT, k.bandT);
    gl.uniform1f(loc.bandA, k.bandA);
    gl.uniform1f(loc.markT, k.markT);
    gl.uniform1f(loc.markA, k.markA);
    gl.uniform1f(loc.clear, g.composer.height / 2);
    gl.uniform1f(loc.sky, hy);
    gl.uniform3f(loc.land, tileX + g.tile.width / 2 - hx, hy - (tileY + g.tile.height / 2), g.tile.width);
    gl.uniform1f(loc.lineA, k.lineA);
    gl.uniform1f(loc.lineScale, k.lineScale);
    gl.uniform1f(loc.sweep, k.sweep);
    const style = getComputedStyle(canvas);
    const ink = parseRgb(style.getPropertyValue("--tern-t1").trim(), [0.93, 0.93, 0.93]);
    const soft = parseRgb(style.getPropertyValue("--tern-t2").trim(), [0.63, 0.63, 0.63]);
    // The mark's tones: white to soft grey on dark; on light black, shading
    // only to charcoal. Tern's four-colour palette (hills' crests, print head,
    // horizon) runs through the same range, so the whole scene is one tone.
    const dark = document.documentElement.classList.contains("dark");
    const depth = dark ? 1 : 0.3;
    const tone = (t: number) => ink.map((c, i) => c + ((soft[i] ?? c) - c) * depth * t);
    gl.uniform3fv(loc.ink, ink);
    gl.uniform3fv(loc.hi, ink);
    gl.uniform3fv(loc.markLo, tone(1));
    gl.uniform3fv(loc.c0, tone(0));
    gl.uniform3fv(loc.c1, tone(0.35));
    gl.uniform3fv(loc.c2, tone(0.7));
    gl.uniform3fv(loc.c3, tone(1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(now: number) {
    frame = 0;
    if (!visible) return;
    if (document.hasFocus()) clock += (now - lastTick) / 1000;
    lastTick = now;
    const s = (now - opened) / 1000;
    const step = Math.floor(clock * 10);
    // Every frame while anything moves continuously; after that only on the 0.1s steps.
    if (s < 2.4 || step !== lastStep) {
      draw(now);
      lastStep = step;
    }
    if (!still.matches) frame = requestAnimationFrame(tick);
  }

  // The intro plays once per New thread screen, the first time it is seen.
  // Leaving the window or the screen and coming back resumes the hills where
  // they were.
  let played = false;
  function resume() {
    lastTick = performance.now();
    if (!played) {
      played = true;
      opened = lastTick;
      clock = 0;
      lastStep = -1;
    }
    if (still.matches) draw(lastTick);
    else if (frame === 0) frame = requestAnimationFrame(tick);
  }

  const observer = new IntersectionObserver(([entry]) => {
    const now = entry?.isIntersecting ?? false;
    if (now && !visible) {
      visible = true;
      resume();
    } else if (!now) {
      visible = false;
    }
  });
  observer.observe(tile);
  const redraw = () => {
    if (visible) draw(performance.now());
  };
  window.addEventListener("resize", redraw);
  const themeObserver = new MutationObserver(redraw);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    themeObserver.disconnect();
    window.removeEventListener("resize", redraw);
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  };
}
