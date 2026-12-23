import type { Curve } from "./bezier";

/**
 * How a track's stored values map onto the target layer.
 *  abs: use the stored value as is
 *  add: target value + (stored - stored at the rest key)
 *  mul: target value * (stored / stored at the rest key)
 */
export type ValueMode = "abs" | "add" | "mul";

/** Interpolation shorthand: Bezier, Linear, Hold. */
export type Interp = "B" | "L" | "H";

/**
 * One temporal ease side per dimension: [speed, influence, raw].
 * speed is normalised (divided by the segment's average speed) so it scales
 * with whatever values and timing the preset is applied with; raw = 1 marks a
 * literal speed for segments without value change.
 */
export type StoredEase = [number, number] | [number, number, number];

export interface AnimKey {
  /** seconds from the start of the preset */
  t: number;
  v: number | number[];
  /** Curve for the segment starting at this key (built-in presets). */
  c?: Curve;
  ii?: Interp;
  oi?: Interp;
  ie?: StoredEase[];
  oe?: StoredEase[];
  /** spatial tangents */
  ist?: number[];
  ost?: number[];
}

export interface AnimTrack {
  /** match names from the layer down to the property */
  path: string[];
  label: string;
  mode: ValueMode;
  keys: AnimKey[];
}

export interface AnimPreset {
  id: string;
  name: string;
  builtin?: boolean;
  /** which key is the layer's resting state for relative values */
  rest: "start" | "end";
  tracks: AnimTrack[];
}

export interface AnimApplyOptions {
  /** frames between each selected layer */
  stagger: number;
  /** 1 = as recorded, 2 = twice as long */
  timeScale: number;
  /** remove existing keys inside the applied range first */
  replace: boolean;
}

export const presetDuration = (p: AnimPreset) => {
  let max = 0;
  for (let i = 0; i < p.tracks.length; i++) {
    const keys = p.tracks[i].keys;
    for (let k = 0; k < keys.length; k++) if (keys[k].t > max) max = keys[k].t;
  }
  return max;
};
