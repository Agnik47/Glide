<script lang="ts">
  import { onMount } from "svelte";
  import "../index.scss";
  import { settings, toast } from "../lib/state.svelte";
  import { evalTS } from "../lib/utils/bolt";
  import EasePanel from "./ease/EasePanel.svelte";
  import AnimPanel from "./anim/AnimPanel.svelte";

  let hostReady = $state(true);

  onMount(() => {
    // Keep buttons from taking keyboard focus, so Space / Ctrl+Z still reach AE
    // instead of re-clicking the last button.
    const keepFocus = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("button")) e.preventDefault();
    };
    document.addEventListener("mousedown", keepFocus);

    if (typeof window.cep !== "undefined") {
      evalTS("glidePing")
        .then((r) => (hostReady = r === "ok"))
        .catch(() => (hostReady = false));
    }
    return () => document.removeEventListener("mousedown", keepFocus);
  });
</script>

<div class="app">
  <header>
    <div class="brand" title="Glide">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2 14 C 8 14, 8 2, 14 2" />
      </svg>
      Glide
    </div>
    <nav>
      <button class:active={settings.tab === "ease"} onclick={() => (settings.tab = "ease")}>Ease</button>
      <button class:active={settings.tab === "animate"} onclick={() => (settings.tab = "animate")}>Animate</button>
      <button disabled title="Coming next: layer tools">Tools</button>
    </nav>
  </header>

  {#if !hostReady}
    <div class="banner">Glide's After Effects script didn't load. Use the panel menu → Refresh.</div>
  {/if}

  <main>
    {#if settings.tab === "ease"}
      <EasePanel />
    {:else}
      <AnimPanel />
    {/if}
  </main>

  {#if toast.text}
    {#key toast.id}
      <div class="toast {toast.kind}" role="status">{toast.text}</div>
    {/key}
  {/if}
</div>

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    box-sizing: border-box;
    padding: 6px 8px 8px;
    gap: 6px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 5px;
    font-weight: 700;
    font-size: 12px;
    letter-spacing: 0.02em;
    color: var(--text);
  }
  .brand path {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2.2;
    stroke-linecap: round;
  }
  nav {
    display: flex;
    gap: 2px;
    background: var(--well);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 2px;
  }
  nav button {
    background: transparent;
    border: none;
    border-radius: 3px;
    color: var(--text-dim);
    font: inherit;
    font-size: 11px;
    padding: 3px 12px;
    cursor: pointer;
  }
  nav button:hover:not(:disabled) {
    color: var(--text);
  }
  nav button.active {
    background: var(--surface-2);
    color: var(--text);
  }
  nav button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  main {
    flex: 1 1 auto;
    min-height: 0;
  }
  .banner {
    flex: none;
    font-size: 11px;
    padding: 5px 8px;
    border-radius: 4px;
    background: rgba(255, 92, 92, 0.15);
    color: var(--danger);
  }
  .toast {
    position: fixed;
    left: 50%;
    bottom: 48px;
    transform: translateX(-50%);
    max-width: calc(100% - 32px);
    box-sizing: border-box;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 11px;
    line-height: 1.35;
    color: var(--text);
    background: var(--surface-2);
    border: 1px solid var(--border);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
    pointer-events: none;
    animation: toast-in 0.16s ease-out;
    text-align: center;
  }
  .toast.ok {
    border-color: var(--accent);
  }
  .toast.warn {
    border-color: var(--warn);
  }
  .toast.error {
    border-color: var(--danger);
    color: #ffd0d0;
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translate(-50%, 6px);
    }
  }
</style>
