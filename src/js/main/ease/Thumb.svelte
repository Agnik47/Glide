<script lang="ts">
  import type { Curve } from "../../../shared/bezier";
  let { curve, size = 34 }: { curve: Curve; size?: number } = $props();

  // Fit overshoot into the box.
  const d = $derived.by(() => {
    const lo = Math.min(0, curve[1], curve[3]);
    const hi = Math.max(1, curve[1], curve[3]);
    const p = 3;
    const s = size - p * 2;
    const x = (v: number) => (p + v * s).toFixed(2);
    const y = (v: number) => (p + ((hi - v) / (hi - lo)) * s).toFixed(2);
    return `M${x(0)},${y(0)} C${x(curve[0])},${y(curve[1])} ${x(curve[2])},${y(curve[3])} ${x(1)},${y(1)}`;
  });
</script>

<svg width={size} height={size} viewBox="0 0 {size} {size}" aria-hidden="true">
  <path {d} />
</svg>

<style>
  svg {
    display: block;
  }
  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
  }
</style>
