<script lang="ts">
  import type { AnimPreset } from "../../../shared/anim";
  import { presetDuration } from "../../../shared/anim";
  import { evalTS } from "../../lib/utils/bolt";
  import { BUILTIN_ANIMS } from "../../lib/anim-presets";
  import { library, notify, settings, uid } from "../../lib/state.svelte";
  import { exportJSON, importJSON } from "../../lib/storage";

  const inAE = typeof window.cep !== "undefined";
  let selectedId = $state(BUILTIN_ANIMS[2].id);
  let busy = $state(false);

  // capture form
  let capturing = $state(false);
  let capName = $state("");
  let capRelative = $state(true);
  let capRest = $state<"end" | "start">("end");

  let renaming = $state("");
  let renameText = $state("");

  const all = $derived<AnimPreset[]>([...BUILTIN_ANIMS, ...library.anims]);
  const selected = $derived(all.find((p) => p.id === selectedId) || BUILTIN_ANIMS[0]);

  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  async function apply(p: AnimPreset = selected) {
    if (!inAE) return notify("Open Glide inside After Effects to apply", "warn");
    if (busy) return;
    busy = true;
    try {
      const r = await evalTS("glideApplyAnim", $state.snapshot(p) as AnimPreset, {
        stagger: Math.max(0, Number(settings.stagger) || 0),
        timeScale: Math.max(0.05, Number(settings.timeScale) || 1),
        replace: settings.replace,
      });
      if (!r.ok) notify(r.error || "Could not apply", "error", 3400);
      else if (r.warnings.length) notify(r.warnings[0], "warn", 4000);
      else notify(`${p.name}: ${plural(r.keys, "key", "keys")} on ${plural(r.props, "property", "properties")}`, "ok");
    } catch (e: any) {
      notify(String(e?.message || e), "error", 4000);
    } finally {
      busy = false;
    }
  }

  async function capture() {
    if (!inAE) return notify("Open Glide inside After Effects to save animations", "warn");
    try {
      const r = await evalTS("glideCaptureAnim", capName.trim(), capRelative, capRest);
      if (!r.ok || !r.preset) return notify(r.error || "Could not save", "error", 3400);
      r.preset.id = uid("a");
      library.anims.unshift(r.preset);
      selectedId = r.preset.id;
      capturing = false;
      const n = r.preset.tracks.length;
      notify(`Saved “${r.preset.name}” (${plural(n, "property", "properties")})`, r.warnings.length ? "warn" : "ok");
    } catch (e: any) {
      notify(String(e?.message || e), "error", 4000);
    }
  }

  let clickTimer = 0;
  const onCard = (p: AnimPreset) => {
    clearTimeout(clickTimer);
    clickTimer = window.setTimeout(() => (selectedId = p.id), 150);
  };
  const onCardDouble = (p: AnimPreset) => {
    clearTimeout(clickTimer);
    selectedId = p.id;
    apply(p);
  };

  const remove = (p: AnimPreset) => {
    library.anims = library.anims.filter((a) => a.id !== p.id);
    if (selectedId === p.id) selectedId = BUILTIN_ANIMS[0].id;
    notify(`Deleted “${p.name}”`);
  };

  const commitRename = (p: AnimPreset) => {
    const t = renameText.trim();
    const m = library.anims.find((a) => a.id === p.id);
    if (t && m) m.name = t;
    renaming = "";
  };

  const step = (key: "stagger" | "timeScale", d: number, min: number) => {
    const v = Math.round(((Number(settings[key]) || 0) + d) * 100) / 100;
    settings[key] = Math.max(min, v);
  };

  const doExport = () => {
    if (!library.anims.length) return notify("Nothing to export yet", "warn");
    const f = exportJSON("glide-animations.json", { glide: "animations", version: 1, presets: $state.snapshot(library.anims) });
    if (f) notify(`Exported ${library.anims.length} animations`, "ok");
  };

  const doImport = () => {
    try {
      const data: any = importJSON();
      if (!data) return;
      const list: any[] = Array.isArray(data) ? data : data.presets;
      let added = 0;
      for (const p of list || []) {
        if (!p || !Array.isArray(p.tracks) || !p.tracks.length) continue;
        library.anims.push({ ...p, id: uid("a"), builtin: false, rest: p.rest === "start" ? "start" : "end" });
        added++;
      }
      notify(added ? `Imported ${added} animations` : "No animations in that file", added ? "ok" : "warn");
    } catch (e) {
      notify("That file isn't a Glide animation file", "error");
    }
  };

  const demoOf = (p: AnimPreset) => ("demo" in p ? (p as any).demo : "custom");
  const secs = (p: AnimPreset) => (presetDuration(p) * (Number(settings.timeScale) || 1)).toFixed(2) + "s";
</script>

<div class="anim">
  <div class="options">
    <div class="opt" title="Frames between each selected layer (in selection order)">
      <span>Stagger</span>
      <button onclick={() => step("stagger", -1, 0)}>−</button>
      <input type="number" min="0" step="1" bind:value={settings.stagger} />
      <button onclick={() => step("stagger", 1, 0)}>+</button>
      <span class="unit">fr</span>
    </div>
    <div class="opt" title="Duration multiplier: 2 = twice as long">
      <span>Time</span>
      <button onclick={() => step("timeScale", -0.25, 0.25)}>−</button>
      <input type="number" min="0.05" step="0.25" bind:value={settings.timeScale} />
      <button onclick={() => step("timeScale", 0.25, 0.25)}>+</button>
      <span class="unit">×</span>
    </div>
    <label class="check" title="Remove existing keys inside the applied time range first">
      <input type="checkbox" bind:checked={settings.replace} /> Replace keys
    </label>
  </div>

  <div class="scroll">
    <div class="head">Built-in</div>
    <div class="grid">
      {#each BUILTIN_ANIMS as p (p.id)}
        <div
          class="card"
          class:active={selectedId === p.id}
          role="button"
          tabindex="-1"
          title="{p.name} · {secs(p)}&#10;Click: select · Double-click: apply to selected layers"
          onclick={() => onCard(p)}
          ondblclick={() => onCardDouble(p)}
          onkeydown={() => {}}
        >
          <div class="stage"><div class="box demo-{demoOf(p)}"></div></div>
          <span class="name">{p.name}</span>
        </div>
      {/each}
    </div>

    <div class="head mine-head">
      <span>Mine <span class="count">{library.anims.length}</span></span>
      <span class="spacer"></span>
      <button class="ghost" onclick={() => { capturing = !capturing; capName = ""; }} title="Save the selected layer's keyframes as a preset">＋ Save from layer</button>
      <button class="ghost icon" onclick={doImport} title="Import animations (.json)">⤓</button>
      <button class="ghost icon" onclick={doExport} title="Export animations (.json)">⤒</button>
    </div>

    {#if capturing}
      <form class="capture" onsubmit={(e) => { e.preventDefault(); capture(); }}>
        <p class="hint">Select an animated layer (optionally its keyed properties) in AE, then save.</p>
        <!-- svelte-ignore a11y_autofocus -->
        <input class="text" type="text" placeholder="Name (defaults to layer name)" bind:value={capName} autofocus />
        <div class="seg" title="Relative: offsets from each target layer's own values. Absolute: exact values.">
          <button type="button" class:active={capRelative} onclick={() => (capRelative = true)}>Relative</button>
          <button type="button" class:active={!capRelative} onclick={() => (capRelative = false)}>Absolute</button>
        </div>
        <div class="seg" title="Which keyframe is the layer's normal state. In-animations rest at the end, out-animations at the start.">
          <button type="button" class:active={capRest === "end"} disabled={!capRelative} onclick={() => (capRest = "end")}>Rest at end</button>
          <button type="button" class:active={capRest === "start"} disabled={!capRelative} onclick={() => (capRest = "start")}>Rest at start</button>
        </div>
        <div class="capture-actions">
          <button type="button" class="ghost" onclick={() => (capturing = false)}>Cancel</button>
          <button type="submit" class="ok">Save animation</button>
        </div>
      </form>
    {/if}

    {#if library.anims.length === 0 && !capturing}
      <p class="empty">Animate a layer in AE, select it, and press <b>＋ Save from layer</b> to reuse that motion on any layer.</p>
    {:else}
      <div class="grid">
        {#each library.anims as p (p.id)}
          <div
            class="card"
            class:active={selectedId === p.id}
            role="button"
            tabindex="-1"
            title="{p.name} · {secs(p)} · {p.tracks.map((t) => t.label).join(', ')}"
            onclick={() => onCard(p)}
            ondblclick={() => renaming !== p.id && onCardDouble(p)}
            onkeydown={() => {}}
          >
            <div class="stage"><div class="box demo-custom"></div></div>
            {#if renaming === p.id}
              <!-- svelte-ignore a11y_autofocus -->
              <input
                class="rename"
                type="text"
                bind:value={renameText}
                autofocus
                onclick={(e) => e.stopPropagation()}
                onblur={() => commitRename(p)}
                onkeydown={(e) => {
                  if (e.key === "Enter") commitRename(p);
                  if (e.key === "Escape") renaming = "";
                }}
              />
            {:else}
              <span class="name">{p.name}</span>
            {/if}
            <button class="mini edit" title="Rename" onclick={(e) => { e.stopPropagation(); renaming = p.id; renameText = p.name; }}>✎</button>
            <button class="mini del" title="Delete" onclick={(e) => { e.stopPropagation(); remove(p); }}>×</button>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <button class="apply" disabled={busy} onclick={() => apply()}>
    Apply <span class="what">{selected.name}</span>
  </button>
</div>

<style>
  .anim {
    display: flex;
    flex-direction: column;
    gap: 6px;
    height: 100%;
    min-height: 0;
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    flex: none;
  }
  .opt {
    display: flex;
    align-items: center;
    gap: 2px;
    font-size: 11px;
    color: var(--text-dim);
  }
  .opt > span:first-child {
    margin-right: 4px;
  }
  .opt button {
    width: 20px;
    height: 22px;
    padding: 0;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--text);
    border-radius: 3px;
    cursor: pointer;
    font: inherit;
  }
  .opt button:hover {
    border-color: var(--accent);
  }
  .opt input {
    width: 38px;
    height: 20px;
    box-sizing: content-box;
    text-align: center;
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: var(--text);
    font: inherit;
    font-size: 11px;
    padding: 0;
    outline: none;
  }
  .opt input::-webkit-inner-spin-button {
    display: none;
  }
  .unit {
    margin-left: 2px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--text-dim);
    cursor: pointer;
  }
  .check input {
    accent-color: var(--accent);
    margin: 0;
  }
  .scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 4px 8px 10px;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 8px 0 6px;
    color: var(--text-dim);
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .mine-head {
    margin-top: 14px;
  }
  .count {
    font-size: 9px;
    margin-left: 2px;
  }
  .spacer {
    flex: 1;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
    gap: 5px;
  }
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 6px 4px 5px;
    border-radius: 5px;
    border: 1px solid transparent;
    background: var(--surface-2);
    cursor: pointer;
    min-width: 0;
    user-select: none;
  }
  .card:hover {
    border-color: var(--border);
  }
  .card.active {
    border-color: var(--accent);
  }
  .stage {
    width: 100%;
    height: 34px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--well);
    border-radius: 3px;
    overflow: hidden;
  }
  .box {
    width: 14px;
    height: 14px;
    border-radius: 3px;
    background: var(--text-dim);
  }
  .card:hover .box,
  .card.active .box {
    background: var(--accent);
  }
  .card:hover .box {
    animation-duration: 1.4s;
    animation-iteration-count: infinite;
    animation-timing-function: linear;
  }
  .card:hover .demo-fade-in { animation-name: g-fade-in; }
  .card:hover .demo-fade-out { animation-name: g-fade-out; }
  .card:hover .demo-pop-in { animation-name: g-pop-in; }
  .card:hover .demo-pop-out { animation-name: g-pop-out; }
  .card:hover .demo-slide-up { animation-name: g-slide-up; }
  .card:hover .demo-slide-down { animation-name: g-slide-down; }
  .card:hover .demo-slide-left { animation-name: g-slide-left; }
  .card:hover .demo-slide-right { animation-name: g-slide-right; }
  .card:hover .demo-zoom-in { animation-name: g-zoom-in; }
  .card:hover .demo-rotate-in { animation-name: g-rotate-in; }
  .card:hover .demo-blur-in { animation-name: g-blur-in; }
  .card:hover .demo-bounce-in { animation-name: g-bounce-in; }
  .card:hover .demo-shake { animation-name: g-shake; }
  .card:hover .demo-custom { animation-name: g-custom; }

  @keyframes g-fade-in { 0% { opacity: 0; } 45%, 100% { opacity: 1; animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); } }
  @keyframes g-fade-out { 0%, 20% { opacity: 1; animation-timing-function: cubic-bezier(0.64, 0, 0.78, 0); } 60%, 100% { opacity: 0; } }
  @keyframes g-pop-in {
    0% { transform: scale(0); opacity: 0; animation-timing-function: cubic-bezier(0.2, 0.8, 0.3, 1); }
    25% { transform: scale(1.1); opacity: 1; animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
    40%, 100% { transform: scale(1); }
  }
  @keyframes g-pop-out {
    0%, 15% { transform: scale(1); animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
    25% { transform: scale(1.1); animation-timing-function: cubic-bezier(0.64, 0, 0.78, 0); }
    50%, 100% { transform: scale(0); }
  }
  @keyframes g-slide-up { 0% { transform: translateY(18px); opacity: 0; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); } 50%, 100% { transform: none; opacity: 1; } }
  @keyframes g-slide-down { 0% { transform: translateY(-18px); opacity: 0; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); } 50%, 100% { transform: none; opacity: 1; } }
  @keyframes g-slide-left { 0% { transform: translateX(24px); opacity: 0; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); } 50%, 100% { transform: none; opacity: 1; } }
  @keyframes g-slide-right { 0% { transform: translateX(-24px); opacity: 0; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); } 50%, 100% { transform: none; opacity: 1; } }
  @keyframes g-zoom-in { 0% { transform: scale(1.8); opacity: 0; animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); } 55%, 100% { transform: none; opacity: 1; } }
  @keyframes g-rotate-in { 0% { transform: rotate(-90deg) scale(0.6); opacity: 0; animation-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1); } 50%, 100% { transform: none; opacity: 1; } }
  @keyframes g-blur-in { 0% { filter: blur(5px); opacity: 0; animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); } 50%, 100% { filter: none; opacity: 1; } }
  @keyframes g-bounce-in {
    0% { transform: scale(0); animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
    18% { transform: scale(1.2); animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
    32% { transform: scale(0.92); animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
    44% { transform: scale(1.04); animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
    56%, 100% { transform: scale(1); }
  }
  @keyframes g-shake {
    0% { transform: rotate(0); } 6% { transform: rotate(12deg); } 13% { transform: rotate(-9deg); }
    20% { transform: rotate(6deg); } 27% { transform: rotate(-3deg); } 34%, 100% { transform: rotate(0); }
  }
  @keyframes g-custom {
    0% { transform: translateX(-14px); animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1); }
    50% { transform: translateX(14px); animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1); }
    100% { transform: translateX(-14px); }
  }

  .name {
    width: 100%;
    font-size: 10px;
    color: var(--text-dim);
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .card:hover .name,
  .card.active .name {
    color: var(--text);
  }
  .rename {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    font-size: 10px;
    color: var(--text);
    background: var(--well);
    border: 1px solid var(--accent);
    border-radius: 3px;
    padding: 1px 3px;
    outline: none;
  }
  .mini {
    position: absolute;
    top: 2px;
    width: 15px;
    height: 15px;
    padding: 0;
    border: none;
    border-radius: 3px;
    background: var(--surface-2);
    color: var(--text-dim);
    font-size: 10px;
    line-height: 15px;
    cursor: pointer;
    opacity: 0;
  }
  .card:hover .mini {
    opacity: 1;
  }
  .mini:hover {
    background: var(--border);
    color: var(--text);
  }
  .edit {
    left: 2px;
  }
  .del {
    right: 2px;
    font-size: 13px;
  }
  .del:hover {
    color: var(--danger);
  }
  .ghost {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text);
    border-radius: 4px;
    font: inherit;
    font-size: 10px;
    padding: 3px 7px;
    cursor: pointer;
    text-transform: none;
    letter-spacing: 0;
  }
  .ghost:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .ghost.icon {
    padding: 3px 6px;
    font-size: 11px;
  }
  .capture {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    margin-bottom: 8px;
    border: 1px solid var(--accent);
    border-radius: 6px;
  }
  .hint {
    margin: 0;
    font-size: 10px;
    color: var(--text-dim);
    line-height: 1.4;
  }
  .text {
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text);
    font: inherit;
    font-size: 11px;
    padding: 4px 6px;
    outline: none;
  }
  .text:focus {
    border-color: var(--accent);
  }
  .seg {
    display: flex;
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 2px;
    gap: 2px;
  }
  .seg button {
    flex: 1;
    background: transparent;
    border: none;
    border-radius: 3px;
    color: var(--text-dim);
    font: inherit;
    font-size: 10px;
    padding: 3px;
    cursor: pointer;
  }
  .seg button.active {
    background: var(--surface-2);
    color: var(--text);
    box-shadow: inset 0 -2px 0 var(--accent);
  }
  .seg button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .capture-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }
  .ok {
    background: var(--accent);
    color: var(--on-accent);
    border: none;
    border-radius: 4px;
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    padding: 4px 10px;
    cursor: pointer;
  }
  .empty {
    color: var(--text-dim);
    font-size: 11px;
    line-height: 1.5;
    text-align: center;
    margin: 10px 8px;
  }
  .apply {
    flex: none;
    height: 32px;
    border: none;
    border-radius: 5px;
    background: var(--accent);
    color: var(--on-accent);
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    padding: 0 10px;
  }
  .apply .what {
    text-transform: none;
    letter-spacing: 0;
    font-weight: 500;
    opacity: 0.75;
    margin-left: 4px;
  }
  .apply:hover {
    filter: brightness(1.08);
  }
  .apply:active {
    transform: translateY(1px);
  }
  .apply:disabled {
    opacity: 0.6;
  }
</style>
