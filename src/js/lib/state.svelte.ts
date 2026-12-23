import type { Curve } from "../../shared/bezier";
import type { AnimPreset } from "../../shared/anim";
import type { CurvePreset } from "./presets";
import { DEFAULT_CURVE } from "./presets";
import { load, save } from "./storage";

export type Mode = "in" | "both" | "out";
export type Tab = "ease" | "animate";

interface Settings {
  tab: Tab;
  mode: Mode;
  curve: Curve;
  presetTab: "library" | "mine";
  showSpeed: boolean;
  collapsed: { [group: string]: boolean };
  stagger: number;
  timeScale: number;
  replace: boolean;
}

const defaults: Settings = {
  tab: "ease",
  mode: "both",
  curve: DEFAULT_CURVE,
  presetTab: "library",
  showSpeed: false,
  collapsed: {},
  stagger: 0,
  timeScale: 1,
  replace: true,
};

const stored = load<Partial<Settings>>("settings", {});
const initial: Settings = { ...defaults, ...stored };
if (!Array.isArray(initial.curve) || initial.curve.length !== 4)
  initial.curve = DEFAULT_CURVE;

export const settings: Settings = $state(initial);

interface CurveFile {
  version: 1;
  presets: CurvePreset[];
}
interface AnimFile {
  version: 1;
  presets: AnimPreset[];
}

export const library = $state({
  curves: load<CurveFile>("curves", { version: 1, presets: [] }).presets,
  anims: load<AnimFile>("animations", { version: 1, presets: [] }).presets,
});

// Persist on change. $effect.root keeps these alive outside components.
$effect.root(() => {
  $effect(() => {
    save("settings", $state.snapshot(settings));
  });
  $effect(() => {
    save("curves", { version: 1, presets: $state.snapshot(library.curves) });
  });
  $effect(() => {
    save("animations", { version: 1, presets: $state.snapshot(library.anims) });
  });
});

// ---------------------------------------------------------------------------
// toast

export const toast = $state({ text: "", kind: "info" as "info" | "ok" | "warn" | "error", id: 0 });
let toastTimer = 0;

export function notify(text: string, kind: "info" | "ok" | "warn" | "error" = "info", ms = 2600) {
  toast.text = text;
  toast.kind = kind;
  toast.id++;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.text = ""), ms);
}

export const uid = (prefix: string) =>
  prefix + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
