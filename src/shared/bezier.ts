/**
 * Glide easing maths.
 *
 * A curve is a CSS-style cubic-bezier [x1, y1, x2, y2] in normalised
 * time (x) / progress (y) space, with P0 = (0,0) and P3 = (1,1).
 *
 * After Effects stores the same thing per keyframe as KeyframeEase
 * { speed, influence }. For a segment from key A to key B with value
 * change dv over duration dt (average speed avg = dv / dt):
 *
 *   A.out: influence = x1 * 100,       speed = (y1 / x1) * avg
 *   B.in : influence = (1 - x2) * 100, speed = ((1 - y2) / (1 - x2)) * avg
 *
 * That places AE's handle end points exactly on P1 and P2, so the AE value
 * graph is the same curve.
 *
 * This file is plain ES3-compatible TypeScript (no modern built-ins) so it can
 * be bundled into both the CEP panel and the ExtendScript host.
 */

export type Curve = [number, number, number, number];

export interface EaseSide {
  speed: number;
  influence: number;
}

/** AE's legal influence range, in percent. */
export const MIN_INFLUENCE = 0.1;
export const MAX_INFLUENCE = 100;
const MIN_X = MIN_INFLUENCE / 100;
const EPS = 1e-6;

const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v;

export const isLinear = (c: Curve) =>
  Math.abs(c[0] - c[1]) < 1e-4 && Math.abs(c[2] - c[3]) < 1e-4;

/** Normalised slope (speed / avg) and influence for the outgoing side. */
export const outSide = (c: Curve): { slope: number; influence: number } => {
  if (isLinear(c)) return { slope: 1, influence: 100 / 3 };
  const x = clamp(c[0], MIN_X, 1);
  return { slope: c[1] / x, influence: x * 100 };
};

/** Normalised slope (speed / avg) and influence for the incoming side. */
export const inSide = (c: Curve): { slope: number; influence: number } => {
  if (isLinear(c)) return { slope: 1, influence: 100 / 3 };
  const x = clamp(1 - c[2], MIN_X, 1);
  return { slope: (1 - c[3]) / x, influence: x * 100 };
};

/** AE ease for the outgoing side of a segment with the given average speed. */
export const outEase = (c: Curve, avg: number): EaseSide => {
  const s = outSide(c);
  return { speed: s.slope * avg, influence: s.influence };
};

/** AE ease for the incoming side of a segment with the given average speed. */
export const inEase = (c: Curve, avg: number): EaseSide => {
  const s = inSide(c);
  return { speed: s.slope * avg, influence: s.influence };
};

/**
 * Inverse: rebuild the curve from the out ease of key A and the in ease of
 * key B. Returns null when the segment has no value change (avg = 0), since
 * the progress axis is then undefined.
 */
export const curveFromEases = (
  out: EaseSide,
  inn: EaseSide,
  avg: number,
): Curve | null => {
  if (Math.abs(avg) < EPS) return null;
  const x1 = clamp(out.influence / 100, 0, 1);
  const y1 = (out.speed / avg) * x1;
  const ix = clamp(inn.influence / 100, 0, 1);
  const x2 = 1 - ix;
  const y2 = 1 - (inn.speed / avg) * ix;
  return [x1, y1, x2, y2];
};

// ---------------------------------------------------------------------------
// Evaluation (used for drawing, preview and tests)

const bez = (t: number, p1: number, p2: number) => {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
};
const bezD = (t: number, p1: number, p2: number) => {
  const u = 1 - t;
  return 3 * u * u * p1 + 6 * u * t * (p2 - p1) + 3 * t * t * (1 - p2);
};

/** Parameter t for a given x, by Newton's method with bisection fallback. */
export const solveT = (x: number, x1: number, x2: number): number => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const err = bez(t, x1, x2) - x;
    if (Math.abs(err) < 1e-7) return t;
    const d = bezD(t, x1, x2);
    if (Math.abs(d) < 1e-6) break;
    t -= err / d;
  }
  let lo = 0;
  let hi = 1;
  t = x;
  for (let i = 0; i < 40; i++) {
    const v = bez(t, x1, x2);
    if (Math.abs(v - x) < 1e-7) break;
    if (v < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return t;
};

/** Progress y at normalised time x. */
export const evaluate = (c: Curve, x: number): number => {
  if (isLinear(c)) return x;
  return bez(solveT(x, c[0], c[2]), c[1], c[3]);
};

/** Normalised speed (dy/dx) at normalised time x. */
export const velocity = (c: Curve, x: number): number => {
  const t = solveT(x, c[0], c[2]);
  const dx = bezD(t, c[0], c[2]);
  const dy = bezD(t, c[1], c[3]);
  return Math.abs(dx) < 1e-9 ? (dy >= 0 ? 1e6 : -1e6) : dy / dx;
};

export const round = (v: number, places = 2) => {
  const f = Math.pow(10, places);
  return Math.round(v * f) / f;
};

export const formatCurve = (c: Curve, places = 2) =>
  round(c[0], places) +
  ", " +
  round(c[1], places) +
  ", " +
  round(c[2], places) +
  ", " +
  round(c[3], places);

/**
 * Parse "0.7, 0.15, 0.54, 0.88", "cubic-bezier(.7,.15,.54,.88)" or
 * "[0.7 0.15 0.54 0.88]" into a curve. x values are clamped to [0, 1].
 */
export const parseCurve = (text: string): Curve | null => {
  const m = text.match(/-?\d*\.?\d+(e-?\d+)?/gi);
  if (!m || m.length !== 4) return null;
  const n: number[] = [];
  for (let i = 0; i < 4; i++) {
    n.push(Number(m[i]));
    if (!isFinite(n[i])) return null;
  }
  return [clamp(n[0], 0, 1), n[1], clamp(n[2], 0, 1), n[3]];
};
