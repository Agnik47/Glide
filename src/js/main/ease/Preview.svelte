<script lang="ts">
  import { onMount } from "svelte";
  import { evaluate, type Curve } from "../../../shared/bezier";

  let { curve }: { curve: Curve } = $props();

  const DURATION = 750;
  let p = $state(0); // progress (may overshoot)
  let x = $state(0); // time
  let raf = 0;
  let timer = 0;
  let mounted = false;

  const play = () => {
    cancelAnimationFrame(raf);
    const c = curve;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / DURATION);
      x = t;
      p = evaluate(c, t);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };

  // Replay a moment after the curve stops changing (not on every drag frame).
  $effect(() => {
    curve; // track
    if (!mounted) return;
    clearTimeout(timer);
    timer = window.setTimeout(play, 220);
  });

  onMount(() => {
    mounted = true;
    p = 1;
    x = 1;
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  });
</script>

<button class="preview" onclick={play} title="Play preview">
  <span class="track"></span>
  <span class="ghost" style="left: calc(8% + {x * 84}%)"></span>
  <span class="dot" style="left: calc(8% + {p * 84}%)"></span>
</button>

<style>
  .preview {
    position: relative;
    display: block;
    width: 100%;
    height: 18px;
    padding: 0;
    border: none;
    background: transparent;
    cursor: pointer;
    flex: none;
  }
  .track {
    position: absolute;
    left: 8%;
    right: 8%;
    top: 50%;
    height: 2px;
    margin-top: -1px;
    border-radius: 1px;
    background: var(--border);
  }
  .dot,
  .ghost {
    position: absolute;
    top: 50%;
    width: 10px;
    height: 10px;
    margin: -5px 0 0 -5px;
    border-radius: 50%;
    will-change: left;
  }
  .dot {
    background: var(--accent);
    box-shadow: 0 0 8px var(--accent-glow);
  }
  .ghost {
    width: 4px;
    height: 4px;
    margin: -2px 0 0 -2px;
    background: var(--text-dim);
    opacity: 0.6;
  }
</style>
