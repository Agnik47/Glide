<script lang="ts">
  import { parseCurve, round, type Curve } from "../../../shared/bezier";

  let { curve = $bindable() }: { curve: Curve } = $props();

  const names = ["x1", "y1", "x2", "y2"];
  let editing = $state(-1);
  let draft = $state("");

  const shown = (i: number) => (editing === i ? draft : String(round(curve[i], 2)));

  const commit = (i: number, text: string) => {
    // A pasted full curve fills all four fields.
    const all = parseCurve(text);
    if (all && /[,\s]/.test(text.trim())) {
      curve = all;
      return;
    }
    const v = Number(text);
    if (!isFinite(v) || text.trim() === "") return;
    const c: Curve = [curve[0], curve[1], curve[2], curve[3]];
    c[i] = i % 2 === 0 ? Math.max(0, Math.min(1, v)) : Math.max(-2, Math.min(3, v));
    curve = c;
  };

  const onKey = (i: number, e: KeyboardEvent) => {
    const el = e.currentTarget as HTMLInputElement;
    if (e.key === "Enter") {
      commit(i, el.value);
      editing = -1;
      el.blur();
    } else if (e.key === "Escape") {
      editing = -1;
      el.blur();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const step = (e.shiftKey ? 0.1 : 0.01) * (e.key === "ArrowUp" ? 1 : -1);
      commit(i, String(round(curve[i] + step, 3)));
      draft = String(round(curve[i], 2));
    }
  };

  const onPaste = (i: number, e: ClipboardEvent) => {
    const text = e.clipboardData?.getData("text") || "";
    if (parseCurve(text) && /[,\s]/.test(text.trim())) {
      e.preventDefault();
      commit(i, text);
      editing = -1;
      (e.currentTarget as HTMLInputElement).blur();
    }
  };
</script>

<div class="values" title="Click to type, ↑/↓ to nudge (Shift ×10). Paste cubic-bezier(…) into any field.">
  {#each names as n, i}
    <label class="field">
      <span>{n}</span>
      <input
        type="text"
        inputmode="decimal"
        spellcheck="false"
        value={shown(i)}
        onfocus={(e) => {
          editing = i;
          draft = String(round(curve[i], 3));
          (e.currentTarget as HTMLInputElement).select();
        }}
        oninput={(e) => (draft = (e.currentTarget as HTMLInputElement).value)}
        onblur={(e) => {
          if (editing === i) commit(i, (e.currentTarget as HTMLInputElement).value);
          editing = -1;
        }}
        onkeydown={(e) => onKey(i, e)}
        onpaste={(e) => onPaste(i, e)}
      />
    </label>
  {/each}
</div>

<style>
  .values {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    flex: 1 1 auto;
    min-width: 0;
  }
  .field {
    display: flex;
    align-items: center;
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 0 0 0 5px;
    min-width: 0;
  }
  .field:focus-within {
    border-color: var(--accent);
  }
  span {
    color: var(--text-dim);
    font-size: 9px;
    margin-right: 2px;
  }
  input {
    width: 100%;
    min-width: 0;
    border: none;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    padding: 4px 4px 4px 0;
    outline: none;
  }
</style>
