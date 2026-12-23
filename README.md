# Glide

A personal easing and animation panel for After Effects (2026 / v26+).

- **Ease tab**: Flow-style curve editor. Drag the two handles (Shift snaps to 0.05, Alt mirrors the other handle), type exact values, or paste `cubic-bezier(…)` into any field. A library of 56 curves (Classic, UI Systems, Overshoot & Snappy) plus your own saved curves in **★ Mine**.
- **Animate tab**: 13 one-click animations (Fade, Pop, Slide, Zoom, Rotate, Blur, Bounce, Shake) that work relative to each layer's own values, with stagger and time scaling. Save any animation from a layer as your own preset.

Built with [Bolt CEP](https://github.com/hyperbrew/bolt-cep) (Vite + Svelte 5 + TypeScript) and ExtendScript.

## Using it in After Effects

1. Restart After Effects once after the first install (it reads the "allow unsigned panels" setting at start-up).
2. **Window → Extensions → Glide**, then dock it wherever you like.

### Ease

1. Select keyframes in the timeline (two or more, or a single key).
2. Pick a preset or shape the curve, then choose a side:
   - **← In**: incoming side of each selected key
   - **↔ Both**: segments between selected keys (a lone key gets both sides)
   - **→ Out**: outgoing side of each selected key
3. Press **Apply**, or double-click a preset to apply it straight away.

Other controls:
- **Read** pulls the curve from two neighbouring selected keyframes into the editor.
- **⇋** flips the curve (turns an ease-in into an ease-out).
- **⧉** copies it as `cubic-bezier()`.
- **★** saves it to Mine.
- **Speed** overlays the speed graph.

Each Apply is one undo step (Ctrl+Z).

Works on 1-D properties, Scale/Anchor/colour (per axis), Position along straight or curved motion paths, separated X/Y/Z, effect parameters, and mask/shape paths. Spatial properties (Position without separated dimensions) can't overshoot in AE; Glide flattens the overshoot and tells you. Separate dimensions if you want a bouncy Position.

### Animate

Select layers, put the time indicator where the animation should start, then double-click a card or press **Apply**.
- **Stagger** offsets each layer, in selection order, by N frames.
- **Time** stretches the animation (2 = twice as long).
- **Replace keys** clears existing keys in that time range first.

**＋ Save from layer** captures a layer's keyframes: either the selected keyed properties, or every animated property on the layer.
- **Relative** presets apply as offsets from the target layer's own values. Scale and Opacity are multiplied; everything else is added.
- **Rest at end / start** says which keyframe is the layer's normal pose: the end for in-animations, the start for out-animations.

Your presets are stored in `%APPDATA%\Glide\` (`curves.json`, `animations.json`, `settings.json`). Use the ⤓ / ⤒ buttons to import or export them.

## Developing

```bash
npm run build     # build into dist/cep (symlinked into AE's CEP extensions folder)
npm test          # unit tests for the easing maths (Vitest)
npm run dev       # hot-reload UI at http://localhost:3000/main/ (see note below)
npm run zxp       # signed .zxp package, if you ever want to share it
```

`npm run dev` repoints the installed panel at the dev server. Run `npm run build` again afterwards so AE loads the built files.

In-AE integration tests. With After Effects open, these create a temporary comp, verify results with AE's own `valueAtTime()`, clean up, and write a report next to the script:

```bash
"D:\Adobe\Adobe After Effects 2026\Support Files\AfterFX.exe" -r "D:\AE-Extensions\Glide\tests\ae\run-in-ae.jsx"
"D:\Adobe\Adobe After Effects 2026\Support Files\AfterFX.exe" -r "D:\AE-Extensions\Glide\tests\ae\run-builtins-in-ae.jsx"
```

(`tests/ae/builtin-anims.json` is a JSON export of `src/js/lib/anim-presets.ts`; regenerate it when the built-ins change.)

### Layout

| Path | What |
| --- | --- |
| `src/shared/bezier.ts` | curve ↔ AE speed/influence maths (shared by panel and host) |
| `src/shared/anim.ts` | animation preset format |
| `src/jsx/aeft/ease.ts` | host: apply / read keyframe ease |
| `src/jsx/aeft/anim.ts` | host: capture / apply animation presets |
| `src/js/lib/presets.ts` | built-in curve library |
| `src/js/lib/anim-presets.ts` | built-in animations |
| `src/js/lib/state.svelte.ts` | settings + saved presets (persisted) |
| `src/js/main/ease/*` | curve editor, values, preview, preset browser |
| `src/js/main/anim/AnimPanel.svelte` | Animate tab |

### Notes learned the hard way

- **ExtendScript is ES3.** It also does **not** short-circuit `&&` inside a `?:` condition, so `a && b.c ? x : y` can still read `b.c`. Use plain `if`s in host code.
- **Units:** AE measures colour speed as distance in 0–255 units, and mask/shape path speed in normalised 0–1 progress.
- **Influence range:** `KeyframeEase` rejects influence outside 0.1–100, and fresh keys can report 0. Build every ease through `mkEase()`.
- **`verbatimModuleSyntax` must stay on.** Without it, Svelte's TS preprocessing drops imports that are only used in markup.
