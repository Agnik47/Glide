/**
 * Derive Glide's surface colours from After Effects' panel colour so the panel
 * matches whatever UI brightness the user picked in AE.
 */
import { csi } from "./utils/bolt";

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const rgb = (r: number, g: number, b: number) => `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`;

function apply(r: number, g: number, b: number) {
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const dark = lum < 0.5;
  const s = dark ? 1 : -1; // lighten on dark themes, darken on light themes
  const root = document.documentElement.style;
  root.setProperty("--bg", rgb(r, g, b));
  root.setProperty("--well", rgb(r - 10 * s, g - 10 * s, b - 10 * s));
  root.setProperty("--surface", rgb(r + 9 * s, g + 9 * s, b + 9 * s));
  root.setProperty("--surface-2", rgb(r + 18 * s, g + 18 * s, b + 18 * s));
  root.setProperty("--border", rgb(r + 26 * s, g + 26 * s, b + 26 * s));
  root.setProperty("--grid", dark ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.07)");
  root.setProperty("--text", dark ? "#d6d6d6" : "#1f1f1f");
  root.setProperty("--text-dim", dark ? "#8b8b8b" : "#5e5e5e");
}

export function initTheme() {
  const read = () => {
    try {
      const env = JSON.parse(window.__adobe_cep__.getHostEnvironment() as string);
      const c = env.appSkinInfo.panelBackgroundColor.color;
      apply(c.red, c.green, c.blue);
    } catch (e) {
      apply(35, 35, 35);
    }
  };
  if ((window as any).__adobe_cep__) {
    read();
    csi.addEventListener("com.adobe.csxs.events.ThemeColorChanged", read, null);
  } else {
    apply(35, 35, 35); // browser preview
  }
}
