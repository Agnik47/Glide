/**
 * Tiny JSON persistence for Glide.
 * Inside AE: files in %APPDATA%\Glide (via CEP's Node.js).
 * In a plain browser (vite dev without AE): localStorage.
 */
import { csi } from "./utils/bolt";
import { fs as nodeFs, path as nodePath } from "./cep/node";

const hasNode = typeof window !== "undefined" && typeof window.cep !== "undefined";
const fs = hasNode ? nodeFs : null;
const path = hasNode ? nodePath : null;

let dir = "";
if (fs && path) {
  try {
    dir = path.join(csi.getSystemPath("userData"), "Glide");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (e) {
    console.error("Glide: cannot create data folder", e);
    dir = "";
  }
}

export const dataFolder = () => dir;

export function load<T>(name: string, fallback: T): T {
  try {
    if (fs && path && dir) {
      const file = path.join(dir, name + ".json");
      if (!fs.existsSync(file)) return fallback;
      return JSON.parse(fs.readFileSync(file, "utf8")) as T;
    }
    const raw = localStorage.getItem("glide." + name);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch (e) {
    console.error("Glide: could not read " + name, e);
    return fallback;
  }
}

const timers: { [name: string]: number } = {};

/** Debounced, atomic write (temp file + rename). */
export function save(name: string, data: unknown, delay = 250) {
  if (timers[name]) clearTimeout(timers[name]);
  timers[name] = window.setTimeout(() => {
    delete timers[name];
    const json = JSON.stringify(data, null, 1);
    try {
      if (fs && path && dir) {
        const file = path.join(dir, name + ".json");
        const tmp = file + ".tmp";
        fs.writeFileSync(tmp, json, "utf8");
        fs.renameSync(tmp, file);
      } else {
        localStorage.setItem("glide." + name, json);
      }
    } catch (e) {
      console.error("Glide: could not save " + name, e);
    }
  }, delay);
}

// ---------------------------------------------------------------------------
// import / export through CEP's native file dialogs

export function exportJSON(defaultName: string, data: unknown): string | null {
  const cep = (window as any).cep;
  if (!cep || !fs) return null;
  const res = cep.fs.showSaveDialogEx("Export Glide presets", "", ["json"], defaultName);
  if (!res || res.err !== 0 || !res.data) return null;
  let file: string = res.data;
  if (!/\.json$/i.test(file)) file += ".json";
  fs.writeFileSync(file, JSON.stringify(data, null, 1), "utf8");
  return file;
}

export function importJSON(): unknown | null {
  const cep = (window as any).cep;
  if (!cep || !fs) return null;
  const res = cep.fs.showOpenDialogEx(false, false, "Import Glide presets", "", ["json"]);
  if (!res || res.err !== 0 || !res.data || res.data.length === 0) return null;
  return JSON.parse(fs.readFileSync(res.data[0], "utf8"));
}
