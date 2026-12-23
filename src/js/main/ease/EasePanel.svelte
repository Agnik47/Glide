<script lang="ts">
  import type { Curve } from "../../../shared/bezier";
  import { evalTS } from "../../lib/utils/bolt";
  import { library, notify, settings, uid, type Mode } from "../../lib/state.svelte";
  import CurveEditor from "./CurveEditor.svelte";
  import Preview from "./Preview.svelte";
  import Values from "./Values.svelte";
  import PresetBrowser from "./PresetBrowser.svelte";

  let busy = $state(false);
  const inAE = typeof window.cep !== "undefined";

  const modes: { id: Mode; icon: string; label: string; tip: string }[] = [
    { id: "in", icon: "←", label: "In", tip: "Ease In: only the incoming side of each selected key" },
    { id: "both", icon: "↔", label: "Both", tip: "Both: the segments between selected keys (a lone key gets both sides)" },
    { id: "out", icon: "→", label: "Out", tip: "Ease Out: only the outgoing side of each selected key" },
  ];

  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  async function apply(c: Curve = settings.curve) {
    if (!inAE) return notify("Open Glide inside After Effects to apply", "warn");
    if (busy) return;
    busy = true;
    try {
      const r = await evalTS("glideApplyEase", c, settings.mode);
      if (!r.ok) notify(r.error || "Could not apply", "error", 3400);
      else if (r.warnings.length) notify(r.warnings[0], "warn", 4200);
      else
        notify(
          `Eased ${plural(r.keys, "key", "keys")} on ${plural(r.props, "property", "properties")}`,
          "ok",
        );
    } catch (e: any) {
      notify(String(e?.message || e), "error", 4000);
    } finally {
      busy = false;
    }
  }

  async function read() {
    if (!inAE) return notify("Open Glide inside After Effects to read keys", "warn");
    try {
      const r = await evalTS("glideReadEase");
      if (r.ok && r.curve) {
        settings.curve = r.curve.map((v) => Math.round(v * 1000) / 1000) as Curve;
        notify("Curve read from keyframes", "ok");
      } else notify(r.error || "Could not read", "warn", 3400);
    } catch (e: any) {
      notify(String(e?.message || e), "error", 4000);
    }
  }

  const flip = () => {
    const c = settings.curve;
    settings.curve = [1 - c[2], 1 - c[3], 1 - c[0], 1 - c[1]].map(
      (v) => Math.round(v * 1000) / 1000,
    ) as Curve;
  };

  const copy = () => {
    const c = settings.curve.map((v) => Math.round(v * 1000) / 1000);
    const text = `cubic-bezier(${c.join(", ")})`;
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {}
    ta.remove();
    notify(ok ? `Copied ${text}` : text, ok ? "ok" : "info");
  };

  const quickSave = () => {
    const name = `Custom ${library.curves.length + 1}`;
    library.curves.unshift({ id: uid("c"), name, curve: [...settings.curve] as Curve });
    notify(`Saved “${name}” to Mine`, "ok");
  };
</script>

<div class="ease">
  <section class="left">
    <div class="editor-wrap">
      <CurveEditor bind:curve={settings.curve} showSpeed={settings.showSpeed} />
      <button
        class="chip"
        class:on={settings.showSpeed}
        title="Show the speed graph"
        onclick={() => (settings.showSpeed = !settings.showSpeed)}>Speed</button
      >
    </div>

    <Preview curve={settings.curve} />

    <div class="row">
      <Values bind:curve={settings.curve} />
      <button class="tool" title="Flip (turn an ease-in into an ease-out)" onclick={flip}>⇋</button>
      <button class="tool" title="Copy as cubic-bezier()" onclick={copy}>⧉</button>
      <button class="tool" title="Save to Mine" onclick={quickSave}>★</button>
    </div>

    <div class="row">
      <button class="tool read" title="Read the curve from two selected keyframes" onclick={read}>
        ⤒ Read
      </button>
      <div class="modes" role="radiogroup" aria-label="Ease side">
        {#each modes as m}
          <button
            class:active={settings.mode === m.id}
            title={m.tip}
            role="radio"
            aria-checked={settings.mode === m.id}
            onclick={() => (settings.mode = m.id)}
          >
            <span class="arrow">{m.icon}</span>{m.label}
          </button>
        {/each}
      </div>
    </div>

    <button class="apply" disabled={busy} onclick={() => apply()}>Apply</button>
  </section>

  <aside class="right">
    <PresetBrowser bind:curve={settings.curve} onapply={(c) => apply(c)} />
  </aside>
</div>

<style>
  .ease {
    display: flex;
    gap: 8px;
    height: 100%;
    min-height: 0;
  }
  .left {
    display: flex;
    flex-direction: column;
    gap: 6px;
    flex: 1.35 1 0;
    min-width: 0;
    min-height: 0;
  }
  .right {
    flex: 1 1 0;
    min-width: 170px;
    max-width: 340px;
    min-height: 0;
  }
  /* Narrow or tall panels: stack the library under the editor. */
  @media (max-width: 470px) {
    .ease {
      flex-direction: column;
    }
    .right {
      max-width: none;
      flex: 1 1 42%;
      min-height: 150px;
    }
    .left {
      flex: 1 1 58%;
    }
  }
  .editor-wrap {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    min-height: 140px;
  }
  .chip {
    position: absolute;
    top: 6px;
    right: 6px;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--text-dim);
    border-radius: 10px;
    font: inherit;
    font-size: 9px;
    padding: 2px 8px;
    cursor: pointer;
  }
  .chip:hover {
    color: var(--text);
  }
  .chip.on {
    color: var(--accent-2);
    border-color: var(--accent-2);
  }
  .row {
    display: flex;
    align-items: stretch;
    gap: 4px;
    flex: none;
  }
  .tool {
    flex: none;
    min-width: 26px;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--text);
    border-radius: 4px;
    font: inherit;
    font-size: 12px;
    padding: 0 6px;
    cursor: pointer;
  }
  .tool:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .tool.read {
    font-size: 11px;
    padding: 4px 9px;
  }
  .modes {
    display: flex;
    flex: 1;
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 2px;
    gap: 2px;
  }
  .modes button {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    background: transparent;
    border: none;
    border-radius: 3px;
    color: var(--text-dim);
    font: inherit;
    font-size: 11px;
    padding: 3px 4px;
    cursor: pointer;
  }
  .modes button:hover {
    color: var(--text);
  }
  .modes button.active {
    background: var(--surface-2);
    color: var(--text);
    box-shadow: inset 0 -2px 0 var(--accent);
  }
  .arrow {
    font-size: 12px;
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
    transition:
      filter 0.12s,
      transform 0.06s;
  }
  .apply:hover {
    filter: brightness(1.08);
  }
  .apply:active {
    transform: translateY(1px);
  }
  .apply:disabled {
    opacity: 0.6;
    cursor: default;
  }
</style>
