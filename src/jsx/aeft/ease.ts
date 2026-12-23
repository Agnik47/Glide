/**
 * Glide host: apply and read keyframe easing in After Effects.
 * Runs in ExtendScript (ES3): no Array.indexOf/map/forEach, no native JSON.
 */
import {
  Curve,
  EaseSide,
  curveFromEases,
  inEase,
  outEase,
} from "../../shared/bezier";

export type EaseMode = "in" | "out" | "both";

export interface ApplyResult {
  ok: boolean;
  props: number;
  keys: number;
  warnings: string[];
  error?: string;
}

export interface ReadResult {
  ok: boolean;
  curve?: Curve;
  error?: string;
}

// ---------------------------------------------------------------------------
// helpers

export const activeComp = (): CompItem | null => {
  if (!app.project) return null;
  const item = app.project.activeItem;
  if (!item) return null;
  return item instanceof CompItem ? item : null;
};

export const isArray = (v: any): v is number[] =>
  v !== null && typeof v === "object" && typeof v.length === "number";

/** Properties in the active comp that have selected keyframes. */
export const keyedSelection = (comp: CompItem): Property[] => {
  const out: Property[] = [];
  const sel = comp.selectedProperties;
  for (let i = 0; i < sel.length; i++) {
    const p = sel[i] as Property;
    if (p.propertyType !== PropertyType.PROPERTY) continue;
    if (!p.canVaryOverTime || p.numKeys < 1) continue;
    if (p.selectedKeys.length < 1) continue;
    out.push(p);
  }
  return out;
};

export const isSpatial = (p: Property) =>
  p.propertyValueType === PropertyValueType.TwoD_SPATIAL ||
  p.propertyValueType === PropertyValueType.ThreeD_SPATIAL;

export const isNumeric = (p: Property) => {
  const t = p.propertyValueType;
  return (
    t === PropertyValueType.OneD ||
    t === PropertyValueType.TwoD ||
    t === PropertyValueType.ThreeD ||
    t === PropertyValueType.TwoD_SPATIAL ||
    t === PropertyValueType.ThreeD_SPATIAL ||
    t === PropertyValueType.COLOR
  );
};

/** Length of the spatial bezier between two keys, sampled. */
const spatialLength = (p: Property, a: number, b: number): number => {
  const p0 = p.keyValue(a) as number[];
  const p3 = p.keyValue(b) as number[];
  const to = p.keyOutSpatialTangent(a) as number[];
  const ti = p.keyInSpatialTangent(b) as number[];
  const dims = p0.length;
  const STEPS = 48;
  let len = 0;
  let prev: number[] = [];
  for (let d = 0; d < dims; d++) prev.push(p0[d]);
  for (let s = 1; s <= STEPS; s++) {
    const t = s / STEPS;
    const u = 1 - t;
    let sq = 0;
    const cur: number[] = [];
    for (let d = 0; d < dims; d++) {
      const v =
        u * u * u * p0[d] +
        3 * u * u * t * (p0[d] + (to[d] || 0)) +
        3 * u * t * t * (p3[d] + (ti[d] || 0)) +
        t * t * t * p3[d];
      cur.push(v);
      sq += (v - prev[d]) * (v - prev[d]);
    }
    len += Math.sqrt(sq);
    prev = cur;
  }
  return len;
};

/**
 * Average speed of the segment a -> b, one entry per temporal-ease dimension.
 * Returns null for a zero-length segment.
 */
export const segmentAverages = (
  p: Property,
  a: number,
  b: number,
): number[] | null => {
  const dt = p.keyTime(b) - p.keyTime(a);
  if (dt <= 0) return null;
  const n = p.keyInTemporalEase(a).length;
  const avgs: number[] = [];

  if (isSpatial(p)) {
    avgs.push(spatialLength(p, a, b) / dt);
    return avgs;
  }

  if (!isNumeric(p)) {
    // Path / custom values: AE measures these on a normalised 0..1 scale.
    for (let d = 0; d < n; d++) avgs.push(1 / dt);
    return avgs;
  }

  const va = p.keyValue(a);
  const vb = p.keyValue(b);
  if (!isArray(va)) {
    avgs.push(((vb as number) - (va as number)) / dt);
    return avgs;
  }
  const A = va as number[];
  const B = vb as number[];
  if (n === 1 && A.length > 1) {
    // A single ease for a multi-value property (colour): AE measures the
    // distance between the two values, with colour channels in 0-255 units.
    const unit = p.propertyValueType === PropertyValueType.COLOR ? 255 : 1;
    let sq = 0;
    for (let d = 0; d < A.length; d++) sq += (B[d] - A[d]) * (B[d] - A[d]);
    avgs.push((Math.sqrt(sq) * unit) / dt);
    return avgs;
  }
  for (let d = 0; d < n; d++) {
    avgs.push(d < A.length ? (B[d] - A[d]) / dt : 0);
  }
  return avgs;
};

/** KeyframeEase with influence clamped to AE's legal 0.1..100 range. */
export const mkEase = (speed: number, influence: number): KeyframeEase => {
  let inf = influence;
  if (!(inf >= 0.1)) inf = 0.1;
  if (inf > 100) inf = 100;
  return new KeyframeEase(isFinite(speed) ? speed : 0, inf); // only constructor call
};

const copyEase = (arr: KeyframeEase[]): KeyframeEase[] => {
  const out: KeyframeEase[] = [];
  for (let i = 0; i < arr.length; i++)
    out.push(mkEase(arr[i].speed, arr[i].influence));
  return out;
};

const pushUnique = (list: string[], msg: string) => {
  for (let i = 0; i < list.length; i++) if (list[i] === msg) return;
  list.push(msg);
};

interface Side {
  key: number;
  side: "in" | "out";
  eases: KeyframeEase[];
}

/** Build the KeyframeEase array for one side of one key. */
const buildSide = (
  p: Property,
  curve: Curve,
  side: "in" | "out",
  a: number,
  b: number,
  warnings: string[],
): KeyframeEase[] | null => {
  const avgs = segmentAverages(p, a, b);
  if (!avgs) return null;
  const spatial = isSpatial(p);
  const eases: KeyframeEase[] = [];
  for (let d = 0; d < avgs.length; d++) {
    const e: EaseSide =
      side === "out" ? outEase(curve, avgs[d]) : inEase(curve, avgs[d]);
    let speed = e.speed;
    if (spatial && speed < 0) {
      speed = 0;
      pushUnique(
        warnings,
        "Spatial properties can't overshoot; overshoot was flattened. Separate dimensions to overshoot Position.",
      );
    }
    eases.push(mkEase(speed, e.influence));
  }
  return eases;
};

/** Decide which key sides to ease for a property, given the mode. */
const planSides = (
  p: Property,
  curve: Curve,
  mode: EaseMode,
  warnings: string[],
): Side[] => {
  const sides: Side[] = [];
  const sel = p.selectedKeys;
  const n = p.numKeys;
  const isSel: { [k: number]: boolean } = {};
  for (let i = 0; i < sel.length; i++) isSel[sel[i]] = true;

  const add = (key: number, side: "in" | "out") => {
    const a = side === "out" ? key : key - 1;
    const b = side === "out" ? key + 1 : key;
    if (a < 1 || b > n) return;
    const eases = buildSide(p, curve, side, a, b, warnings);
    if (eases) sides.push({ key, side, eases });
  };

  for (let i = 0; i < sel.length; i++) {
    const k = sel[i];
    if (mode === "out") add(k, "out");
    else if (mode === "in") add(k, "in");
    else {
      const prev = isSel[k - 1] === true;
      const next = isSel[k + 1] === true;
      if (next) add(k, "out");
      if (prev) add(k, "in");
      if (!prev && !next) {
        // A lone selected key: ease both of its sides.
        add(k, "in");
        add(k, "out");
      }
    }
  }
  return sides;
};

/** Write the planned sides to the property, one call per key. */
const writeSides = (p: Property, sides: Side[]): number => {
  // group by key
  const byKey: { [k: number]: { inn?: KeyframeEase[]; out?: KeyframeEase[] } } =
    {};
  const order: number[] = [];
  for (let i = 0; i < sides.length; i++) {
    const s = sides[i];
    if (!byKey[s.key]) {
      byKey[s.key] = {};
      order.push(s.key);
    }
    if (s.side === "in") byKey[s.key].inn = s.eases;
    else byKey[s.key].out = s.eases;
  }

  const BEZ = KeyframeInterpolationType.BEZIER;
  const canBez = p.isInterpolationTypeValid(BEZ);
  for (let i = 0; i < order.length; i++) {
    const k = order[i];
    const change = byKey[k];
    if (canBez) {
      const inType = change.inn ? BEZ : p.keyInInterpolationType(k);
      const outType = change.out ? BEZ : p.keyOutInterpolationType(k);
      p.setInterpolationTypeAtKey(k, inType, outType);
    }
    p.setTemporalContinuousAtKey(k, false);
    p.setTemporalAutoBezierAtKey(k, false);
    const inE = change.inn || copyEase(p.keyInTemporalEase(k));
    const outE = change.out || copyEase(p.keyOutTemporalEase(k));
    p.setTemporalEaseAtKey(k, inE as any, outE as any);
  }
  return order.length;
};

// ---------------------------------------------------------------------------
// public API (called from the panel via evalTS)

export const glideApplyEase = (curve: Curve, mode: EaseMode): ApplyResult => {
  const result: ApplyResult = { ok: false, props: 0, keys: 0, warnings: [] };
  const comp = activeComp();
  if (!comp) {
    result.error = "Open a composition and select keyframes.";
    return result;
  }
  const props = keyedSelection(comp);
  if (props.length === 0) {
    result.error = "Select some keyframes first.";
    return result;
  }

  app.beginUndoGroup("Glide: Apply Ease");
  try {
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const sides = planSides(p, curve, mode, result.warnings);
      if (sides.length === 0) continue;
      result.keys += writeSides(p, sides);
      result.props++;
    }
  } catch (e) {
    result.error = String(e) + ((e as any).line ? " (line " + (e as any).line + ")" : "");
  } finally {
    app.endUndoGroup();
  }

  if (!result.error && result.keys === 0)
    result.error =
      mode === "both"
        ? "Select at least two keyframes, or one with a neighbour."
        : "No keyframe has a neighbour on that side.";
  result.ok = !result.error;
  return result;
};

/** Out ease of key a as {speed, influence}, treating LINEAR as a straight handle. */
const sideEase = (
  p: Property,
  key: number,
  side: "in" | "out",
  dim: number,
  avg: number,
): EaseSide | null => {
  const type =
    side === "out"
      ? p.keyOutInterpolationType(key)
      : p.keyInInterpolationType(key);
  if (type === KeyframeInterpolationType.HOLD) return null;
  if (type === KeyframeInterpolationType.LINEAR)
    return { speed: avg, influence: 100 / 3 };
  const arr =
    side === "out" ? p.keyOutTemporalEase(key) : p.keyInTemporalEase(key);
  const e = arr[dim < arr.length ? dim : 0];
  return { speed: e.speed, influence: e.influence };
};

export const glideReadEase = (): ReadResult => {
  const comp = activeComp();
  if (!comp) return { ok: false, error: "Open a composition first." };
  const props = keyedSelection(comp);
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const sel = p.selectedKeys;
    const a = sel[0];
    const b = sel.length > 1 ? sel[1] : a + 1;
    if (b > p.numKeys || b !== a + 1) continue;
    const avgs = segmentAverages(p, a, b);
    if (!avgs) continue;
    // Use the dimension that moves the most.
    let dim = 0;
    for (let d = 1; d < avgs.length; d++)
      if (Math.abs(avgs[d]) > Math.abs(avgs[dim])) dim = d;
    const avg = avgs[dim];
    const o = sideEase(p, a, "out", dim, avg);
    const n = sideEase(p, b, "in", dim, avg);
    if (!o || !n) return { ok: false, error: "That segment is a hold keyframe." };
    const curve = curveFromEases(o, n, avg);
    if (!curve) continue;
    return { ok: true, curve };
  }
  return {
    ok: false,
    error: "Select two neighbouring keyframes whose values differ.",
  };
};
