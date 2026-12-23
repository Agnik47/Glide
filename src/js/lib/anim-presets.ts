import type { AnimPreset, AnimTrack } from "../../shared/anim";
import type { Curve } from "../../shared/bezier";

/**
 * Built-in animation presets. Values are relative to the layer's own resting
 * state: "mul" multiplies (1 = rest), "add" offsets (0 = rest), so the same
 * preset works on any layer.
 */

const OUT_SMOOTH: Curve = [0.16, 1, 0.3, 1]; // expo out
const OUT_QUINT: Curve = [0.22, 1, 0.36, 1];
const IN_QUINT: Curve = [0.64, 0, 0.78, 0];
const SETTLE: Curve = [0.4, 0, 0.2, 1];
const POP: Curve = [0.2, 0.8, 0.3, 1];
const BACK_OUT: Curve = [0.34, 1.56, 0.64, 1];

const T = ["ADBE Transform Group"];
const SCALE = T.concat("ADBE Scale");
const POS = T.concat("ADBE Position");
const OPAC = T.concat("ADBE Opacity");
const ROT = T.concat("ADBE Rotate Z");
const BLUR = ["ADBE Effect Parade", "ADBE Gaussian Blur 2", "ADBE Gaussian Blur 2-0001"];

const fadeIn = (dur: number, c: Curve = OUT_SMOOTH): AnimTrack => ({
  path: OPAC,
  label: "Opacity",
  mode: "mul",
  keys: [{ t: 0, v: 0, c }, { t: dur, v: 1 }],
});

const fadeOut = (start: number, dur: number): AnimTrack => ({
  path: OPAC,
  label: "Opacity",
  mode: "mul",
  keys: [{ t: start, v: 1, c: IN_QUINT }, { t: start + dur, v: 0 }],
});

const slideIn = (dx: number, dy: number): AnimPreset["tracks"] => [
  {
    path: POS,
    label: "Position",
    mode: "add",
    keys: [{ t: 0, v: [dx, dy], c: OUT_QUINT }, { t: 0.6, v: [0, 0] }],
  },
  fadeIn(0.3),
];

export interface BuiltinAnim extends AnimPreset {
  /** CSS demo class played on hover */
  demo: string;
}

export const BUILTIN_ANIMS: BuiltinAnim[] = [
  {
    id: "b-fade-in",
    name: "Fade In",
    builtin: true,
    demo: "fade-in",
    rest: "end",
    tracks: [fadeIn(0.5)],
  },
  {
    id: "b-fade-out",
    name: "Fade Out",
    builtin: true,
    demo: "fade-out",
    rest: "start",
    tracks: [fadeOut(0, 0.5)],
  },
  {
    id: "b-pop-in",
    name: "Pop In",
    builtin: true,
    demo: "pop-in",
    rest: "end",
    tracks: [
      {
        path: SCALE,
        label: "Scale",
        mode: "mul",
        keys: [
          { t: 0, v: [0, 0, 1], c: POP },
          { t: 0.3, v: [1.1, 1.1, 1], c: SETTLE },
          { t: 0.5, v: [1, 1, 1] },
        ],
      },
      fadeIn(0.15),
    ],
  },
  {
    id: "b-pop-out",
    name: "Pop Out",
    builtin: true,
    demo: "pop-out",
    rest: "start",
    tracks: [
      {
        path: SCALE,
        label: "Scale",
        mode: "mul",
        keys: [
          { t: 0, v: [1, 1, 1], c: SETTLE },
          { t: 0.15, v: [1.1, 1.1, 1], c: IN_QUINT },
          { t: 0.45, v: [0, 0, 1] },
        ],
      },
      fadeOut(0.3, 0.15),
    ],
  },
  { id: "b-slide-up", name: "Slide Up", builtin: true, demo: "slide-up", rest: "end", tracks: slideIn(0, 120) },
  { id: "b-slide-down", name: "Slide Down", builtin: true, demo: "slide-down", rest: "end", tracks: slideIn(0, -120) },
  { id: "b-slide-left", name: "Slide Left", builtin: true, demo: "slide-left", rest: "end", tracks: slideIn(160, 0) },
  { id: "b-slide-right", name: "Slide Right", builtin: true, demo: "slide-right", rest: "end", tracks: slideIn(-160, 0) },
  {
    id: "b-zoom-in",
    name: "Zoom In",
    builtin: true,
    demo: "zoom-in",
    rest: "end",
    tracks: [
      {
        path: SCALE,
        label: "Scale",
        mode: "mul",
        keys: [{ t: 0, v: [1.4, 1.4, 1], c: OUT_SMOOTH }, { t: 0.7, v: [1, 1, 1] }],
      },
      fadeIn(0.35),
    ],
  },
  {
    id: "b-rotate-in",
    name: "Rotate In",
    builtin: true,
    demo: "rotate-in",
    rest: "end",
    tracks: [
      { path: ROT, label: "Rotation", mode: "add", keys: [{ t: 0, v: -90, c: BACK_OUT }, { t: 0.6, v: 0 }] },
      {
        path: SCALE,
        label: "Scale",
        mode: "mul",
        keys: [{ t: 0, v: [0.6, 0.6, 1], c: OUT_QUINT }, { t: 0.6, v: [1, 1, 1] }],
      },
      fadeIn(0.3),
    ],
  },
  {
    id: "b-blur-in",
    name: "Blur In",
    builtin: true,
    demo: "blur-in",
    rest: "end",
    tracks: [
      { path: BLUR, label: "Gaussian Blur", mode: "abs", keys: [{ t: 0, v: 40, c: OUT_SMOOTH }, { t: 0.6, v: 0 }] },
      fadeIn(0.4),
    ],
  },
  {
    id: "b-bounce-in",
    name: "Bounce In",
    builtin: true,
    demo: "bounce-in",
    rest: "end",
    tracks: [
      {
        path: SCALE,
        label: "Scale",
        mode: "mul",
        keys: [
          { t: 0, v: [0, 0, 1], c: OUT_QUINT },
          { t: 0.25, v: [1.2, 1.2, 1], c: SETTLE },
          { t: 0.45, v: [0.92, 0.92, 1], c: SETTLE },
          { t: 0.62, v: [1.04, 1.04, 1], c: SETTLE },
          { t: 0.8, v: [1, 1, 1] },
        ],
      },
      fadeIn(0.12),
    ],
  },
  {
    id: "b-shake",
    name: "Shake",
    builtin: true,
    demo: "shake",
    rest: "start",
    tracks: [
      {
        path: ROT,
        label: "Rotation",
        mode: "add",
        keys: [
          { t: 0, v: 0, c: SETTLE },
          { t: 0.08, v: 8, c: SETTLE },
          { t: 0.18, v: -6, c: SETTLE },
          { t: 0.28, v: 4, c: SETTLE },
          { t: 0.38, v: -2, c: SETTLE },
          { t: 0.48, v: 0 },
        ],
      },
    ],
  },
];
