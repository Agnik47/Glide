<script lang="ts">
  import type { Curve } from "../../../shared/bezier";
  import { BUILTIN_GROUPS, type CurvePreset } from "../../lib/presets";
  import { library, notify, settings, uid } from "../../lib/state.svelte";
  import { exportJSON, importJSON } from "../../lib/storage";
  import Thumb from "./Thumb.svelte";

  let {
    curve = $bindable(),
    onapply,
  }: { curve: Curve; onapply: (c: Curve) => void } = $props();

  let query = $state("");
  let naming = $state(false);
  let newName = $state("");
  let renaming = $state("");
  let renameText = $state("");
  let dragId = $state("");
  let overId = $state("");

  const same = (a: Curve, b: Curve) =>
    Math.abs(a[0] - b[0]) < 5e-3 &&
    Math.abs(a[1] - b[1]) < 5e-3 &&
    Math.abs(a[2] - b[2]) < 5e-3 &&
    Math.abs(a[3] - b[3]) < 5e-3;

  const match = (p: CurvePreset) =>
    !query || p.name.toLowerCase().indexOf(query.toLowerCase()) >= 0;

  const pick = (p: CurvePreset) => {
    curve = [p.curve[0], p.curve[1], p.curve[2], p.curve[3]];
  };

  // Delay single-click so a double-click doesn't load twice.
  let clickTimer = 0;
  const onCard = (p: CurvePreset) => {
    clearTimeout(clickTimer);
    clickTimer = window.setTimeout(() => pick(p), 160);
  };
  const onCardDouble = (p: CurvePreset) => {
    clearTimeout(clickTimer);
    pick(p);
    onapply(p.curve);
  };

  const inMine = (p: CurvePreset) => library.curves.some((m) => same(m.curve, p.curve));

  const star = (p: CurvePreset) => {
    if (inMine(p)) {
      library.curves = library.curves.filter((m) => !same(m.curve, p.curve));
      notify(`Removed “${p.name}” from Mine`);
    } else {
      library.curves.push({ id: uid("c"), name: p.name, curve: [...p.curve] as Curve });
      notify(`Added “${p.name}” to Mine`, "ok");
    }
  };

  const startSave = () => {
    settings.presetTab = "mine";
    naming = true;
    newName = `Custom ${library.curves.length + 1}`;
  };

  const confirmSave = () => {
    const name = newName.trim() || `Custom ${library.curves.length + 1}`;
    library.curves.unshift({ id: uid("c"), name, curve: [...curve] as Curve });
    naming = false;
    notify(`Saved “${name}”`, "ok");
  };

  const remove = (p: CurvePreset) => {
    library.curves = library.curves.filter((m) => m.id !== p.id);
    notify(`Deleted “${p.name}”`);
  };

  const commitRename = (p: CurvePreset) => {
    const t = renameText.trim();
    if (t) {
      const m = library.curves.find((x) => x.id === p.id);
      if (m) m.name = t;
    }
    renaming = "";
  };

  const drop = (targetId: string) => {
    const list = library.curves;
    const from = list.findIndex((m) => m.id === dragId);
    const to = list.findIndex((m) => m.id === targetId);
    if (from < 0 || to < 0 || from === to) return;
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
  };

  const doExport = () => {
    if (library.curves.length === 0) return notify("Nothing to export yet", "warn");
    const file = exportJSON("glide-curves.json", {
      glide: "curves",
      version: 1,
      presets: $state.snapshot(library.curves),
    });
    if (file) notify(`Exported ${library.curves.length} curves`, "ok");
  };

  const doImport = () => {
    try {
      const data: any = importJSON();
      if (!data) return;
      const list: any[] = Array.isArray(data) ? data : data.presets;
      let added = 0;
      for (const p of list || []) {
        const c = p && p.curve;
        if (!Array.isArray(c) || c.length !== 4 || c.some((v: any) => typeof v !== "number")) continue;
        if (library.curves.some((m) => same(m.curve, c as Curve))) continue;
        library.curves.push({ id: uid("c"), name: String(p.name || "Imported"), curve: c as Curve });
        added++;
      }
      notify(added ? `Imported ${added} curves` : "No new curves in that file", added ? "ok" : "warn");
    } catch (e) {
      notify("That file isn't a Glide preset file", "error");
    }
  };

  const mineFiltered = $derived(library.curves.filter(match));
</script>

<div class="browser">
  <div class="tabs">
    <button class:active={settings.presetTab === "library"} onclick={() => (settings.presetTab = "library")}>
      Library
    </button>
    <button class:active={settings.presetTab === "mine"} onclick={() => (settings.presetTab = "mine")}>
      ★ Mine <span class="count">{library.curves.length}</span>
    </button>
  </div>

  <div class="search">
    <input type="text" placeholder="Search curves" bind:value={query} spellcheck="false" />
    {#if query}<button class="clear" onclick={() => (query = "")} title="Clear">×</button>{/if}
  </div>

  <div class="scroll">
    {#if settings.presetTab === "library"}
      {#each BUILTIN_GROUPS as g}
        {@const items = g.presets.filter(match)}
        {#if items.length}
          <button
            class="group"
            onclick={() => (settings.collapsed[g.id] = !settings.collapsed[g.id])}
          >
            <span class="caret" class:closed={settings.collapsed[g.id] && !query}>▾</span>
            {g.name}
            <span class="count">{items.length}</span>
          </button>
          {#if !settings.collapsed[g.id] || query}
            <div class="grid">
              {#each items as p (p.id)}
                <div
                  class="card"
                  class:active={same(p.curve, curve)}
                  title="{p.name}  ({p.curve.join(', ')})&#10;Click: load · Double-click: apply"
                  role="button"
                  tabindex="-1"
                  onclick={() => onCard(p)}
                  ondblclick={() => onCardDouble(p)}
                  onkeydown={() => {}}
                >
                  <Thumb curve={p.curve} />
                  <span class="name">{p.name}</span>
                  <button
                    class="mini star"
                    class:on={inMine(p)}
                    title={inMine(p) ? "Remove from Mine" : "Add to Mine"}
                    onclick={(e) => {
                      e.stopPropagation();
                      star(p);
                    }}>★</button
                  >
                </div>
              {/each}
            </div>
          {/if}
        {/if}
      {/each}
    {:else}
      <div class="mine-bar">
        <button class="ghost" onclick={startSave} title="Save the current curve">＋ Save current</button>
        <span class="spacer"></span>
        <button class="ghost icon" onclick={doImport} title="Import curves (.json)">⤓</button>
        <button class="ghost icon" onclick={doExport} title="Export curves (.json)">⤒</button>
      </div>

      {#if naming}
        <form
          class="naming"
          onsubmit={(e) => {
            e.preventDefault();
            confirmSave();
          }}
        >
          <Thumb {curve} size={26} />
          <!-- svelte-ignore a11y_autofocus -->
          <input type="text" bind:value={newName} autofocus onkeydown={(e) => e.key === "Escape" && (naming = false)} />
          <button type="submit" class="ok">Save</button>
        </form>
      {/if}

      {#if library.curves.length === 0 && !naming}
        <p class="empty">
          No saved curves yet.<br />Shape a curve and press <b>＋ Save current</b>, or ★ any library preset.
        </p>
      {:else}
        <div class="grid">
          {#each mineFiltered as p (p.id)}
            <div
              class="card"
              class:active={same(p.curve, curve)}
              class:over={overId === p.id && dragId !== p.id}
              title="{p.name}  ({p.curve.map((v) => Math.round(v * 100) / 100).join(', ')})&#10;Click: load · Double-click: apply · Drag: reorder"
              role="button"
              tabindex="-1"
              draggable={renaming !== p.id && !query}
              ondragstart={() => (dragId = p.id)}
              ondragover={(e) => {
                e.preventDefault();
                overId = p.id;
              }}
              ondragleave={() => overId === p.id && (overId = "")}
              ondrop={(e) => {
                e.preventDefault();
                drop(p.id);
                dragId = overId = "";
              }}
              ondragend={() => (dragId = overId = "")}
              onclick={() => onCard(p)}
              ondblclick={() => renaming !== p.id && onCardDouble(p)}
              onkeydown={() => {}}
            >
              <Thumb curve={p.curve} />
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
              <button
                class="mini edit"
                title="Rename"
                onclick={(e) => {
                  e.stopPropagation();
                  renaming = p.id;
                  renameText = p.name;
                }}>✎</button
              >
              <button
                class="mini del"
                title="Delete"
                onclick={(e) => {
                  e.stopPropagation();
                  remove(p);
                }}>×</button
              >
            </div>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .browser {
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    height: 100%;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 6px;
    overflow: hidden;
  }
  .tabs {
    display: flex;
    flex: none;
    border-bottom: 1px solid var(--border);
  }
  .tabs button {
    flex: 1;
    padding: 6px 4px;
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    color: var(--text-dim);
    font: inherit;
    font-size: 11px;
    cursor: pointer;
  }
  .tabs button:hover {
    color: var(--text);
  }
  .tabs button.active {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
  .count {
    font-size: 9px;
    color: var(--text-dim);
    margin-left: 2px;
  }
  .search {
    position: relative;
    flex: none;
    padding: 6px 6px 2px;
  }
  .search input {
    width: 100%;
    box-sizing: border-box;
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text);
    font: inherit;
    font-size: 11px;
    padding: 4px 22px 4px 7px;
    outline: none;
  }
  .search input:focus {
    border-color: var(--accent);
  }
  .clear {
    position: absolute;
    right: 9px;
    top: 7px;
    border: none;
    background: transparent;
    color: var(--text-dim);
    cursor: pointer;
    font-size: 13px;
    line-height: 1;
  }
  .scroll {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 2px 6px 8px;
    min-height: 0;
  }
  .group {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    margin: 6px 0 4px;
    padding: 2px 0;
    background: transparent;
    border: none;
    color: var(--text-dim);
    font: inherit;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    cursor: pointer;
    text-align: left;
  }
  .group:hover {
    color: var(--text);
  }
  .caret {
    display: inline-block;
    transition: transform 0.12s;
  }
  .caret.closed {
    transform: rotate(-90deg);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(58px, 1fr));
    gap: 4px;
  }
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 6px 2px 4px;
    border-radius: 5px;
    border: 1px solid transparent;
    background: var(--surface-2);
    color: var(--text);
    cursor: pointer;
    min-width: 0;
    user-select: none;
  }
  .card:hover {
    border-color: var(--border);
    color: var(--accent);
  }
  .card.active {
    border-color: var(--accent);
    color: var(--accent);
  }
  .card.over {
    border-color: var(--accent-2);
    border-style: dashed;
  }
  .name {
    width: 100%;
    font-size: 9px;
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
    font-size: 9px;
    color: var(--text);
    background: var(--well);
    border: 1px solid var(--accent);
    border-radius: 3px;
    padding: 1px 2px;
    outline: none;
  }
  .mini {
    position: absolute;
    top: 1px;
    width: 15px;
    height: 15px;
    padding: 0;
    border: none;
    border-radius: 3px;
    background: transparent;
    color: var(--text-dim);
    font-size: 10px;
    line-height: 15px;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.1s;
  }
  .card:hover .mini,
  .mini.on {
    opacity: 1;
  }
  .mini:hover {
    background: var(--border);
    color: var(--text);
  }
  .star {
    right: 1px;
  }
  .star.on {
    color: var(--accent);
  }
  .edit {
    left: 1px;
  }
  .del {
    right: 1px;
    font-size: 13px;
  }
  .del:hover {
    color: var(--danger);
  }
  .mine-bar {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 4px 0 6px;
  }
  .spacer {
    flex: 1;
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
  }
  .ghost:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .ghost.icon {
    padding: 3px 6px;
    font-size: 11px;
  }
  .naming {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 6px;
    padding: 4px;
    border: 1px solid var(--accent);
    border-radius: 5px;
    color: var(--accent);
  }
  .naming input {
    flex: 1;
    min-width: 0;
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: var(--text);
    font: inherit;
    font-size: 11px;
    padding: 3px 5px;
    outline: none;
  }
  .ok {
    background: var(--accent);
    color: var(--on-accent);
    border: none;
    border-radius: 3px;
    font: inherit;
    font-size: 10px;
    font-weight: 600;
    padding: 4px 8px;
    cursor: pointer;
  }
  .empty {
    color: var(--text-dim);
    font-size: 11px;
    line-height: 1.5;
    text-align: center;
    margin: 18px 8px;
  }
</style>
