import type { Curve } from "../../shared/bezier";

export interface CurvePreset {
  id: string;
  name: string;
  curve: Curve;
}

export interface PresetGroup {
  id: string;
  name: string;
  presets: CurvePreset[];
}

const p = (id: string, name: string, curve: Curve): CurvePreset => ({
  id,
  name,
  curve,
});

/**
 * Classic Penner-style easings as cubic-bezier approximations
 * (the same values used by CSS libraries and easings.net).
 */
const classic: CurvePreset[] = [
  p("linear", "Linear", [0, 0, 1, 1]),
  p("ease", "Ease", [0.25, 0.1, 0.25, 1]),
  p("ease-in", "Ease In", [0.42, 0, 1, 1]),
  p("ease-out", "Ease Out", [0, 0, 0.58, 1]),
  p("ease-in-out", "Ease In Out", [0.42, 0, 0.58, 1]),
  p("sine-in", "Sine In", [0.12, 0, 0.39, 0]),
  p("sine-out", "Sine Out", [0.61, 1, 0.88, 1]),
  p("sine-in-out", "Sine In Out", [0.37, 0, 0.63, 1]),
  p("quad-in", "Quad In", [0.11, 0, 0.5, 0]),
  p("quad-out", "Quad Out", [0.5, 1, 0.89, 1]),
  p("quad-in-out", "Quad In Out", [0.45, 0, 0.55, 1]),
  p("cubic-in", "Cubic In", [0.32, 0, 0.67, 0]),
  p("cubic-out", "Cubic Out", [0.33, 1, 0.68, 1]),
  p("cubic-in-out", "Cubic In Out", [0.65, 0, 0.35, 1]),
  p("quart-in", "Quart In", [0.5, 0, 0.75, 0]),
  p("quart-out", "Quart Out", [0.25, 1, 0.5, 1]),
  p("quart-in-out", "Quart In Out", [0.76, 0, 0.24, 1]),
  p("quint-in", "Quint In", [0.64, 0, 0.78, 0]),
  p("quint-out", "Quint Out", [0.22, 1, 0.36, 1]),
  p("quint-in-out", "Quint In Out", [0.83, 0, 0.17, 1]),
  p("expo-in", "Expo In", [0.7, 0, 0.84, 0]),
  p("expo-out", "Expo Out", [0.16, 1, 0.3, 1]),
  p("expo-in-out", "Expo In Out", [0.87, 0, 0.13, 1]),
  p("circ-in", "Circ In", [0.55, 0, 1, 0.45]),
  p("circ-out", "Circ Out", [0, 0.55, 0.45, 1]),
  p("circ-in-out", "Circ In Out", [0.85, 0, 0.15, 1]),
  p("back-in", "Back In", [0.36, 0, 0.66, -0.56]),
  p("back-out", "Back Out", [0.34, 1.56, 0.64, 1]),
  p("back-in-out", "Back In Out", [0.68, -0.6, 0.32, 1.6]),
];

/** Curves from UI design systems. */
const ui: CurvePreset[] = [
  p("md-standard", "Material Standard", [0.2, 0, 0, 1]),
  p("md-emph-decel", "Material Emphasized Decel", [0.05, 0.7, 0.1, 1]),
  p("md-emph-accel", "Material Emphasized Accel", [0.3, 0, 0.8, 0.15]),
  p("md-decel", "Material Decelerate", [0, 0, 0, 1]),
  p("md-accel", "Material Accelerate", [0.3, 0, 1, 1]),
  p("md-legacy", "Material Legacy", [0.4, 0, 0.2, 1]),
  p("ios-smooth", "iOS Smooth", [0.32, 0.72, 0, 1]),
  p("ios-default", "iOS Default", [0.42, 0, 0.58, 1]),
  p("fluent-decel", "Fluent Decelerate", [0.1, 0.9, 0.2, 1]),
  p("fluent-accel", "Fluent Accelerate", [0.9, 0.1, 1, 0.2]),
  p("fluent-p2p", "Fluent Point to Point", [0.55, 0.55, 0, 1]),
  p("fluent-fast-out", "Fluent Fast Out Slow In", [0, 0, 0, 1]),
];

/** Overshoot, anticipation and snappy motion-graphics curves. */
const snappy: CurvePreset[] = [
  p("smooth-60", "Smooth 60", [0.6, 0, 0.4, 1]),
  p("smooth-80", "Smooth 80", [0.8, 0, 0.2, 1]),
  p("smooth-out", "Smooth Out", [0.1, 0.8, 0.2, 1]),
  p("snap", "Snap", [0.9, 0, 0.1, 1]),
  p("whip", "Whip", [0.7, 0, 0.1, 1]),
  p("hard-stop", "Hard Stop", [0, 0.9, 0.1, 1]),
  p("launch", "Launch", [0.9, 0, 1, 0.1]),
  p("slow-mo", "Slow Mo", [0.05, 0.9, 0.95, 0.1]),
  p("overshoot-soft", "Overshoot Soft", [0.34, 1.3, 0.64, 1]),
  p("overshoot", "Overshoot", [0.3, 1.6, 0.5, 1]),
  p("overshoot-strong", "Overshoot Strong", [0.25, 2, 0.45, 1]),
  p("anticipate", "Anticipate", [0.6, -0.28, 0.74, 0.05]),
  p("anticipate-strong", "Anticipate Strong", [0.7, -0.6, 0.8, 0]),
  p("anticipate-overshoot", "Anticipate Overshoot", [0.68, -0.55, 0.27, 1.55]),
  p("punch", "Punch", [0.15, 1.45, 0.4, 0.95]),
];

export const BUILTIN_GROUPS: PresetGroup[] = [
  { id: "classic", name: "Classic", presets: classic },
  { id: "ui", name: "UI Systems", presets: ui },
  { id: "snappy", name: "Overshoot & Snappy", presets: snappy },
];

export const DEFAULT_CURVE: Curve = [0.6, 0, 0.4, 1];
