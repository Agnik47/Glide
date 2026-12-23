/**
 * Glide host: capture and apply animation presets.
 * ExtendScript (ES3) — loops only, no modern array helpers.
 */
import { inEase, outEase } from "../../shared/bezier";
import type {
  AnimApplyOptions,
  AnimKey,
  AnimPreset,
  AnimTrack,
  Interp,
  StoredEase,
  ValueMode,
} from "../../shared/anim";
import {
  activeComp,
  isArray,
  isNumeric,
  isSpatial,
  mkEase,
  segmentAverages,
} from "./ease";
import type { ApplyResult } from "./ease";

const EPS = 1e-6;

const pushUnique = (list: string[], msg: string) => {
  for (let i = 0; i < list.length; i++) if (list[i] === msg) return;
  list.push(msg);
};

const toInterp = (t: KeyframeInterpolationType): Interp =>
  t === KeyframeInterpolationType.HOLD
    ? "H"
    : t === KeyframeInterpolationType.LINEAR
      ? "L"
      : "B";

const fromInterp = (i: Interp | undefined): KeyframeInterpolationType =>
  i === "H"
    ? KeyframeInterpolationType.HOLD
    : i === "L"
      ? KeyframeInterpolationType.LINEAR
      : KeyframeInterpolationType.BEZIER;

const copyNums = (v: any): number | number[] => {
  if (!isArray(v)) return v as number;
  const out: number[] = [];
  for (let i = 0; i < v.length; i++) out.push(v[i]);
  return out;
};

/** Match-name path from the layer down to a property. */
const pathOf = (p: Property): string[] => {
  const path: string[] = [];
  let cur: any = p;
  while (cur && cur.propertyDepth > 0) {
    path.unshift(cur.matchName);
    cur = cur.parentProperty;
  }
  return path;
};

/** Resolve a match-name path on a layer, adding missing effects. */
const resolvePath = (layer: Layer, path: string[]): Property | null => {
  let cur: any = layer;
  for (let i = 0; i < path.length; i++) {
    let next = null;
    try {
      next = cur.property(path[i]);
    } catch (e) {
      next = null;
    }
    if (!next && cur.matchName === "ADBE Effect Parade") {
      try {
        if (cur.canAddProperty(path[i])) next = cur.addProperty(path[i]);
      } catch (e) {
        next = null;
      }
    }
    if (!next) return null;
    cur = next;
  }
  return cur.propertyType === PropertyType.PROPERTY ? (cur as Property) : null;
};

const defaultMode = (p: Property, relative: boolean): ValueMode => {
  if (!relative) return "abs";
  const m = p.matchName;
  if (m === "ADBE Scale" || m === "ADBE Opacity") return "mul";
  return "add";
};

const storeEase = (
  arr: KeyframeEase[],
  avgs: number[] | null,
): StoredEase[] => {
  const out: StoredEase[] = [];
  for (let d = 0; d < arr.length; d++) {
    const avg = avgs ? avgs[d < avgs.length ? d : 0] : 0;
    if (Math.abs(avg) > EPS) out.push([arr[d].speed / avg, arr[d].influence]);
    else out.push([arr[d].speed, arr[d].influence, 1]);
  }
  return out;
};

// ---------------------------------------------------------------------------
// capture

const collectAnimated = (group: any, out: Property[]) => {
  for (let i = 1; i <= group.numProperties; i++) {
    const p = group.property(i);
    if (!p) continue;
    if (p.propertyType === PropertyType.PROPERTY) {
      if (p.numKeys > 0 && p.matchName !== "ADBE Marker") out.push(p);
    } else {
      collectAnimated(p, out);
    }
  }
};

export interface CaptureResult {
  ok: boolean;
  preset?: AnimPreset;
  warnings: string[];
  error?: string;
}

export const glideCaptureAnim = (
  name: string,
  relative: boolean,
  rest: "start" | "end",
): CaptureResult => {
  const res: CaptureResult = { ok: false, warnings: [] };
  const comp = activeComp();
  if (!comp) {
    res.error = "Open a composition first.";
    return res;
  }
  const layers = comp.selectedLayers;
  if (layers.length < 1) {
    res.error = "Select the animated layer to save.";
    return res;
  }
  const layer = layers[0];

  // Selected keyed properties on that layer, or every animated property.
  let props: Property[] = [];
  const sel = comp.selectedProperties;
  for (let i = 0; i < sel.length; i++) {
    const p = sel[i] as any;
    if (p.propertyType !== PropertyType.PROPERTY || p.numKeys < 1) continue;
    let owner: any = p;
    while (owner.parentProperty) owner = owner.parentProperty;
    if (owner.index === layer.index) props.push(p);
  }
  if (props.length === 0) collectAnimated(layer, props);
  if (props.length === 0) {
    res.error = "That layer has no keyframes.";
    return res;
  }

  // Key ranges: selected keys if any, else all keys.
  const ranges: number[][] = [];
  let t0 = 1e9;
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const keys: number[] = [];
    if (p.selectedKeys.length > 0)
      for (let k = 0; k < p.selectedKeys.length; k++) keys.push(p.selectedKeys[k]);
    else for (let k = 1; k <= p.numKeys; k++) keys.push(k);
    ranges.push(keys);
    if (p.keyTime(keys[0]) < t0) t0 = p.keyTime(keys[0]);
  }

  const tracks: AnimTrack[] = [];
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!isNumeric(p)) {
      pushUnique(res.warnings, "Skipped non-numeric properties (paths, text).");
      continue;
    }
    if (p.dimensionsSeparated) continue; // its X/Y children carry the keys
    const keys = ranges[i];
    const spatial = isSpatial(p);
    const track: AnimTrack = {
      path: pathOf(p),
      label: p.name,
      mode: defaultMode(p, relative),
      keys: [],
    };
    for (let j = 0; j < keys.length; j++) {
      const k = keys[j];
      let next = 0;
      let prev = 0;
      if (j + 1 < keys.length) {
        if (keys[j + 1] === k + 1) next = k + 1;
      }
      if (j > 0) {
        if (keys[j - 1] === k - 1) prev = k - 1;
      }
      const key: AnimKey = {
        t: p.keyTime(k) - t0,
        v: copyNums(p.keyValue(k)),
        ii: toInterp(p.keyInInterpolationType(k)),
        oi: toInterp(p.keyOutInterpolationType(k)),
        ie: storeEase(p.keyInTemporalEase(k), prev ? segmentAverages(p, prev, k) : null),
        oe: storeEase(p.keyOutTemporalEase(k), next ? segmentAverages(p, k, next) : null),
      };
      if (spatial) {
        key.ist = copyNums(p.keyInSpatialTangent(k)) as number[];
        key.ost = copyNums(p.keyOutSpatialTangent(k)) as number[];
      }
      track.keys.push(key);
    }
    tracks.push(track);
  }

  if (tracks.length === 0) {
    res.error = "Nothing on that layer can be saved as an animation.";
    return res;
  }

  res.preset = {
    id: "u" + new Date().getTime(),
    name: name || layer.name,
    rest,
    tracks,
  };
  res.ok = true;
  return res;
};

// ---------------------------------------------------------------------------
// apply

const resolveValue = (
  stored: number | number[],
  restV: number | number[],
  ref: any,
  mode: ValueMode,
): any => {
  if (mode === "abs" || ref === undefined || ref === null) return stored;
  const one = (s: number, r: number, base: number) => {
    if (mode === "add") return base + (s - r);
    return Math.abs(r) > EPS ? (base * s) / r : base + (s - r);
  };
  if (!isArray(ref)) {
    return one(
      isArray(stored) ? (stored as number[])[0] : (stored as number),
      isArray(restV) ? (restV as number[])[0] : (restV as number),
      ref as number,
    );
  }
  const out: number[] = [];
  const S = isArray(stored) ? (stored as number[]) : [stored as number];
  const R = isArray(restV) ? (restV as number[]) : [restV as number];
  for (let d = 0; d < ref.length; d++) {
    if (d < S.length) out.push(one(S[d], d < R.length ? R[d] : S[d], ref[d]));
    else out.push(ref[d]);
  }
  return out;
};

const fitArray = (v: number[] | undefined, len: number): number[] => {
  const out: number[] = [];
  for (let d = 0; d < len; d++) {
    let x = 0;
    if (v) {
      if (d < v.length) x = v[d];
    }
    out.push(x);
  }
  return out;
};

/** Split a combined Position track for a layer with separated dimensions. */
const splitPosition = (track: AnimTrack): AnimTrack[] => {
  const out: AnimTrack[] = [];
  const names = ["ADBE Position_0", "ADBE Position_1", "ADBE Position_2"];
  for (let d = 0; d < 3; d++) {
    const keys: AnimKey[] = [];
    for (let k = 0; k < track.keys.length; k++) {
      const src = track.keys[k];
      const v = src.v as number[];
      if (!isArray(v) || d >= v.length) break;
      keys.push({ t: src.t, v: v[d], c: src.c, ii: src.ii, oi: src.oi });
    }
    if (keys.length === track.keys.length && keys.length > 0)
      out.push({
        path: ["ADBE Transform Group", names[d]],
        label: track.label,
        mode: track.mode,
        keys,
      });
  }
  return out;
};

const applyTrack = (
  layer: Layer,
  track: AnimTrack,
  rest: "start" | "end",
  start: number,
  opts: AnimApplyOptions,
  res: ApplyResult,
) => {
  let path = track.path;
  const last = path[path.length - 1];
  if (last === "ADBE Position") {
    const pos = resolvePath(layer, path);
    if (pos && pos.dimensionsSeparated) {
      const parts = splitPosition(track);
      for (let i = 0; i < parts.length; i++)
        applyTrack(layer, parts[i], rest, start, opts, res);
      return;
    }
  }

  const p = resolvePath(layer, path);
  if (!p || !p.canVaryOverTime || !isNumeric(p) || p.dimensionsSeparated) {
    pushUnique(res.warnings, "Skipped “" + track.label + "” on layers without it.");
    return;
  }
  const keys = track.keys;
  if (keys.length === 0) return;
  const scale = opts.timeScale > 0 ? opts.timeScale : 1;
  let frame = 1 / 30;
  if (layer.containingComp) frame = layer.containingComp.frameDuration;
  const times: number[] = [];
  for (let k = 0; k < keys.length; k++) times.push(start + keys[k].t * scale);

  // The layer's resting value: read where the preset's rest key will land.
  const ref = p.valueAtTime(times[rest === "end" ? times.length - 1 : 0], true);
  const restV = keys[rest === "end" ? keys.length - 1 : 0].v;

  if (opts.replace && p.numKeys > 0) {
    const lo = times[0] - frame / 2;
    const hi = times[times.length - 1] + frame / 2;
    for (let k = p.numKeys; k >= 1; k--) {
      const t = p.keyTime(k);
      if (t >= lo && t <= hi) p.removeKey(k);
    }
  }

  // values first
  for (let k = 0; k < keys.length; k++)
    p.setValueAtTime(times[k], resolveValue(keys[k].v, restV, ref, track.mode));

  const idx: number[] = [];
  for (let k = 0; k < keys.length; k++) idx.push(p.nearestKeyIndex(times[k]));

  const spatial = isSpatial(p);
  const canBez = p.isInterpolationTypeValid(KeyframeInterpolationType.BEZIER);

  // interpolation + spatial tangents
  for (let k = 0; k < keys.length; k++) {
    const key = keys[k];
    const i = idx[k];
    if (canBez) {
      // Plain ifs: ExtendScript doesn't short-circuit && inside a ?: condition.
      let ii = key.ii;
      let oi = key.oi;
      if (key.c) oi = "B";
      if (k > 0) {
        if (keys[k - 1].c) ii = "B";
      }
      p.setInterpolationTypeAtKey(i, fromInterp(ii), fromInterp(oi));
    }
    p.setTemporalContinuousAtKey(i, false);
    p.setTemporalAutoBezierAtKey(i, false);
    if (spatial) {
      const dims = (p.keyValue(i) as number[]).length;
      p.setSpatialContinuousAtKey(i, false);
      p.setSpatialAutoBezierAtKey(i, false);
      p.setSpatialTangentsAtKey(i, fitArray(key.ist, dims) as any, fitArray(key.ost, dims) as any);
    }
  }

  // temporal eases, now that values and tangents are final
  for (let k = 0; k < keys.length; k++) {
    const i = idx[k];
    const key = keys[k];
    const curIn = p.keyInTemporalEase(i);
    const curOut = p.keyOutTemporalEase(i);
    const n = curIn.length;
    const inAvgs = k > 0 ? segmentAverages(p, idx[k - 1], i) : null;
    const outAvgs = k + 1 < keys.length ? segmentAverages(p, i, idx[k + 1]) : null;

    const build = (
      side: "in" | "out",
      avgs: number[] | null,
      stored: StoredEase[] | undefined,
      curve: any,
      cur: KeyframeEase[],
    ): KeyframeEase[] => {
      const arr: KeyframeEase[] = [];
      for (let d = 0; d < n; d++) {
        const avg = avgs ? avgs[d < avgs.length ? d : 0] : 0;
        if (curve && avgs) {
          const e = side === "out" ? outEase(curve, avg) : inEase(curve, avg);
          let sp = e.speed;
          if (spatial && sp < 0) sp = 0;
          arr.push(mkEase(sp, e.influence));
        } else if (stored && stored.length > 0) {
          const s = stored[d < stored.length ? d : 0];
          let speed = s[0] * avg;
          if (s.length > 2) {
            if (s[2] === 1) speed = s[0];
          }
          if (spatial && speed < 0) speed = 0;
          arr.push(mkEase(speed, s[1]));
        } else {
          arr.push(mkEase(cur[d].speed, cur[d].influence));
        }
      }
      return arr;
    };

    const prevCurve = k > 0 ? keys[k - 1].c : undefined;
    const inArr = build("in", inAvgs, key.ie, prevCurve, curIn);
    const outArr = build("out", outAvgs, key.oe, key.c, curOut);
    p.setTemporalEaseAtKey(i, inArr as any, outArr as any);
    res.keys++;
  }
  res.props++;
};

export const glideApplyAnim = (
  preset: AnimPreset,
  opts: AnimApplyOptions,
): ApplyResult => {
  const res: ApplyResult = { ok: false, props: 0, keys: 0, warnings: [] };
  const comp = activeComp();
  if (!comp) {
    res.error = "Open a composition first.";
    return res;
  }
  const layers = comp.selectedLayers;
  if (layers.length < 1) {
    res.error = "Select one or more layers.";
    return res;
  }
  app.beginUndoGroup("Glide: " + preset.name);
  try {
    const t0 = comp.time;
    const stagger = (opts.stagger || 0) * comp.frameDuration;
    for (let l = 0; l < layers.length; l++) {
      const layer = layers[l];
      for (let t = 0; t < preset.tracks.length; t++)
        applyTrack(layer, preset.tracks[t], preset.rest, t0 + l * stagger, opts, res);
    }
  } catch (e) {
    res.error = String(e) + ((e as any).line ? " (line " + (e as any).line + ")" : "");
  } finally {
    app.endUndoGroup();
  }
  if (!res.error && res.keys === 0) res.error = "Nothing was applied.";
  res.ok = !res.error;
  return res;
};
