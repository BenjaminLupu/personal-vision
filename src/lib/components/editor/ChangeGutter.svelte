<script lang="ts">
  import { t } from "$lib/i18n";
  // In the left margin of the page, a vertical blue bar at the height of each proposed modification
  // (stronger for the one selected in the panel). It is measured from where the modifications are on
  // screen, so it is measured again whenever the page changes.
  import { onMount } from "svelte";
  import { exchange } from "$lib/stores/exchange.svelte";

  let host: HTMLDivElement | undefined = $state();
  let bars = $state<{ key: string; top: number; height: number }[]>([]);
  let frame = 0;

  function measure() {
    const paper = host?.parentElement;
    if (!paper) return;
    const base = paper.getBoundingClientRect();
    const spans = new Map<string, { top: number; bottom: number }>();
    for (const el of paper.querySelectorAll<HTMLElement>("[data-chg]")) {
      const key = el.dataset.chg!;
      for (const r of el.getClientRects()) {
        if (!r.height) continue;
        const s = spans.get(key) ?? { top: Infinity, bottom: -Infinity };
        s.top = Math.min(s.top, r.top);
        s.bottom = Math.max(s.bottom, r.bottom);
        spans.set(key, s);
      }
    }
    bars = [...spans].map(([key, s]) => ({ key, top: s.top - base.top, height: s.bottom - s.top }));
  }
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  }

  $effect(() => {
    void exchange.placed;
    void exchange.current;
    schedule();
  });

  onMount(() => {
    const paper = host!.parentElement!;
    // the bars live in the paper too: their own changes are not the page changing
    const mutations = new MutationObserver((records) => {
      if (records.some((r) => !(r.target instanceof Element ? r.target : r.target.parentElement)?.closest(".chg-gutters"))) schedule();
    });
    mutations.observe(paper, { childList: true, subtree: true, characterData: true });
    const sizes = new ResizeObserver(schedule);
    sizes.observe(paper);
    window.addEventListener("resize", schedule);
    return () => {
      mutations.disconnect();
      sizes.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  });

  function pick(key: string) {
    exchange.select(key);
  }
</script>

<div class="chg-gutters" bind:this={host} aria-hidden="true">
  {#each bars as b (b.key)}
    <button
      type="button"
      tabindex="-1"
      class="bar"
      class:current={exchange.current?.key === b.key}
      style:top="{b.top}px"
      style:height="{b.height}px"
      title={t("Modification proposée")}
      onclick={() => pick(b.key)}
    ></button>
  {/each}
</div>

<style>
  .chg-gutters {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .bar {
    position: absolute;
    left: 52px;
    width: 3px;
    padding: 0;
    border: 0;
    border-radius: 2px;
    background: var(--chg);
    opacity: 0.5;
    pointer-events: auto;
    cursor: pointer;
  }
  .bar::before {
    content: "";
    position: absolute;
    inset: 0 -7px;
  }
  .bar:hover,
  .bar.current {
    opacity: 1;
  }
  .bar.current {
    width: 4px;
    left: 51.5px;
  }
</style>
