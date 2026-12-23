<script lang="ts">
  import { onMount } from "svelte";
  import { velocity, round, type Curve } from "../../../shared/bezier";

  let {
    curve = $bindable(),
    showSpeed = false,
  }: { curve: Curve; showSpeed?: boolean } = $props();

  const PAD = 16;
  const GRAB = 26; // px radius to pick up a handle from empty space

  let wrap: HTMLDivElement;
  let svg: SVGSVGElement;
  let w = $state(320);
  let h = $state(240);
  let drag = $state<0 | 1 | 2>(0);
  let hover = $state<0 | 1 | 2>(0);
  let lo = $state(0);
  let hi = $state(1);

  // Vertical range fits overshoot; frozen while dragging so nothing jumps.
  $effect(() => {
    if (drag) return;
    const a = Math.min(0, curve[1], curve[3]);
    const b = Math.max(1, curve[1], curve[3]);
    const m = (b - a) * 0.04;
    lo = a - m;
    hi = b + m;
  });

  const pw = $derived(Math.max(10, w - PAD * 2));
  const ph = $derived(Math.max(10, h - PAD * 2));
  const sx = (x: number) => PAD + x * pw;
  const sy = (y: number) => PAD + ((hi - y) / (hi - lo)) * ph;
  const ix = (px: number) => (px - PAD) / pw;
  const iy = (py: number) => hi - ((py - PAD) / ph) * (hi - lo);

  const path = $derived(
    `M${sx(0)},${sy(0)} C${sx(curve[0])},${sy(curve[1])} ${sx(curve[2])},${sy(curve[3])} ${sx(1)},${sy(1)}`,
  );

  // Speed graph, normalised to its own peak.
  const speedPath = $derived.by(() => {
    if (!showSpeed) return "";
    const N = 72;
    const v: number[] = [];
    let max = 0;
    for (let i = 0; i <= N; i++) {
      const s = Math.max(-8, Math.min(8, velocity(curve, i / N)));
      v.push(s);
      max = Math.max(max, Math.abs(s));
    }
    if (max < 1e-6) max = 1;
    const base = sy(lo + (hi - lo) * 0.02);
    const top = sy(hi - (hi - lo) * 0.08);
    let d = "";
    for (let i = 0; i <= N; i++) {
      const y = base - (v[i] / max) * (base - top);
      d += (i ? "L" : "M") + sx(i / N).toFixed(1) + "," + y.toFixed(1);
    }
    return d;
  });

  const grid = [0.25, 0.5, 0.75];

  // --- interaction -------------------------------------------------------
  let pending: { x: number; y: number; shift: boolean; alt: boolean } | null = null;
  let raf = 0;

  const local = (e: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    return { px: e.clientX - r.left, py: e.clientY - r.top };
  };

  const nearest = (px: number, py: number): 0 | 1 | 2 => {
    const d1 = Math.hypot(px - sx(curve[0]), py - sy(curve[1]));
    const d2 = Math.hypot(px - sx(curve[2]), py - sy(curve[3]));
    const d = Math.min(d1, d2);
    if (d > GRAB) return 0;
    return d1 <= d2 ? 1 : 2;
  };

  const flush = () => {
    raf = 0;
    if (!pending || !drag) return;
    let { x, y } = pending;
    if (pending.shift) {
      x = Math.round(x * 20) / 20;
      y = Math.round(y * 20) / 20;
    }
    x = Math.max(0, Math.min(1, x));
    y = Math.max(-2, Math.min(3, y));
    x = round(x, 3);
    y = round(y, 3);
    const c: Curve = [curve[0], curve[1], curve[2], curve[3]];
    if (drag === 1) {
      c[0] = x;
      c[1] = y;
      if (pending.alt) {
        c[2] = round(1 - x, 3);
        c[3] = round(1 - y, 3);
      }
    } else {
      c[2] = x;
      c[3] = y;
      if (pending.alt) {
        c[0] = round(1 - x, 3);
        c[1] = round(1 - y, 3);
      }
    }
    curve = c;
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const { px, py } = local(e);
    const which = nearest(px, py);
    if (!which) return;
    drag = which;
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const onMove = (e: PointerEvent) => {
    const { px, py } = local(e);
    if (!drag) {
      hover = nearest(px, py);
      return;
    }
    pending = { x: ix(px), y: iy(py), shift: e.shiftKey, alt: e.altKey };
    if (!raf) raf = requestAnimationFrame(flush);
  };

  const onUp = (e: PointerEvent) => {
    if (!drag) return;
    if (pending) flush();
    pending = null;
    drag = 0;
    try {
      svg.releasePointerCapture(e.pointerId);
    } catch (_) {}
  };

  onMount(() => {
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      w = Math.round(r.width);
      h = Math.round(r.height);
    });
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  });

  const label = (i: 1 | 2) =>
    i === 1
      ? `${round(curve[0], 2)}, ${round(curve[1], 2)}`
      : `${round(curve[2], 2)}, ${round(curve[3], 2)}`;
</script>

<div class="editor" bind:this={wrap}>
  <svg
    bind:this={svg}
    width={w}
    height={h}
    class:grabbing={drag !== 0}
    class:grab={hover !== 0 && drag === 0}
    onpointerdown={onDown}
    onpointermove={onMove}
    onpointerup={onUp}
    onpointercancel={onUp}
    onpointerleave={() => (hover = 0)}
    role="application"
    aria-label="Curve editor"
  >
    <defs>
      <clipPath id="plot-clip">
        <rect x={PAD} y={0} width={pw} height={h} />
      </clipPath>
    </defs>

    <!-- grid -->
    <rect x={sx(0)} y={sy(1)} width={pw} height={sy(0) - sy(1)} class="unit" />
    {#each grid as g}
      <line x1={sx(g)} y1={sy(hi)} x2={sx(g)} y2={sy(lo)} class="grid" />
      <line x1={sx(0)} y1={sy(g)} x2={sx(1)} y2={sy(g)} class="grid" />
    {/each}
    <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(0)} class="base" />
    <line x1={sx(0)} y1={sy(1)} x2={sx(1)} y2={sy(1)} class="base" />
    <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} class="linear" />

    {#if showSpeed}
      <path d={speedPath} class="speed" clip-path="url(#plot-clip)" />
    {/if}

    <!-- handles -->
    <line x1={sx(0)} y1={sy(0)} x2={sx(curve[0])} y2={sy(curve[1])} class="arm" />
    <line x1={sx(1)} y1={sy(1)} x2={sx(curve[2])} y2={sy(curve[3])} class="arm" />

    <path d={path} class="curve" />

    <circle cx={sx(0)} cy={sy(0)} r="3" class="anchor" />
    <circle cx={sx(1)} cy={sy(1)} r="3" class="anchor" />

    {#each [1, 2] as i}
      {@const hx = sx(curve[i === 1 ? 0 : 2])}
      {@const hy = sy(curve[i === 1 ? 1 : 3])}
      <circle cx={hx} cy={hy} r="11" class="halo" class:on={hover === i || drag === i} />
      <circle cx={hx} cy={hy} r="5" class="handle" class:on={hover === i || drag === i} />
      {#if drag === i}
        <text
          x={Math.min(Math.max(hx, PAD + 34), w - PAD - 34)}
          y={hy < PAD + 26 ? hy + 24 : hy - 14}
          class="tip">{label(i as 1 | 2)}</text
        >
      {/if}
    {/each}
  </svg>
</div>

<style>
  .editor {
    position: relative;
    flex: 1 1 auto;
    min-height: 140px;
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 6px;
    overflow: hidden;
  }
  svg {
    position: absolute;
    inset: 0;
    display: block;
    touch-action: none;
    user-select: none;
  }
  svg.grab {
    cursor: grab;
  }
  svg.grabbing {
    cursor: grabbing;
  }
  .unit {
    fill: rgba(255, 255, 255, 0.015);
  }
  .grid {
    stroke: var(--grid);
    stroke-width: 1;
  }
  .base {
    stroke: var(--border);
    stroke-width: 1;
  }
  .linear {
    stroke: var(--grid);
    stroke-width: 1;
    stroke-dasharray: 3 4;
  }
  .speed {
    fill: none;
    stroke: var(--accent-2);
    stroke-width: 1.25;
    opacity: 0.55;
  }
  .arm {
    stroke: var(--accent);
    stroke-width: 1.5;
    opacity: 0.85;
  }
  .curve {
    fill: none;
    stroke: var(--curve);
    stroke-width: 2.25;
    stroke-linecap: round;
  }
  .anchor {
    fill: var(--curve);
  }
  .halo {
    fill: var(--accent);
    opacity: 0;
    transition: opacity 0.12s;
  }
  .halo.on {
    opacity: 0.18;
  }
  .handle {
    fill: var(--well);
    stroke: var(--accent);
    stroke-width: 2;
    transition: r 0.1s;
  }
  .handle.on {
    fill: var(--accent);
  }
  .tip {
    fill: var(--text);
    font-size: 10px;
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
    paint-order: stroke;
    stroke: var(--well);
    stroke-width: 3px;
  }
</style>
