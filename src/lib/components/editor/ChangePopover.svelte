<script lang="ts">
  import { t } from "$lib/i18n";
  // The two small buttons (validate / refuse) that appear, always in the same place — centred just above
  // the first line of the modification — when the pointer is on a proposed modification. They stay a moment
  // after the pointer leaves, so they can be reached. Not shown while Claude works on the text.
  import ActionIcon from "$lib/components/ActionIcon.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { rightTabs } from "$lib/stores/rightTabs.svelte";

  let key = $state<string | null>(null);
  let box = $state({ x: 0, y: 0 });
  let overButtons = false;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  const parts = (k: string) => [...document.querySelectorAll<HTMLElement>(`[data-chg="${CSS.escape(k)}"]`)];

  function show(k: string) {
    clearTimeout(hideTimer);
    if (exchange.locked) return;
    const rect = parts(k).map((e) => e.getClientRects()[0]).find((r) => r && r.width);
    if (!rect) return;
    exchange.hotKey = k; // the editors frame it
    box = { x: rect.left + rect.width / 2, y: rect.top };
    key = k;
  }

  function hide() {
    exchange.hotKey = null;
    key = null;
  }

  function later() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!overButtons) hide();
    }, 350);
  }

  function over(e: PointerEvent) {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>("[data-chg]");
    if (el?.dataset.chg) show(el.dataset.chg);
  }
  function out(e: PointerEvent) {
    if ((e.target as Element | null)?.closest?.("[data-chg]")) later();
  }

  // a click on a proposed modification of the text shows it in the tab Changes, which comes to the front (the page does not move: the
  // modification is under the pointer); the modification stays the one shown when the pointer goes away
  function pick(e: MouseEvent) {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>("[data-chg]");
    if (!el?.dataset.chg || (e.target as Element).closest(".chg-popover")) return;
    exchange.select(el.dataset.chg);
    rightTabs.openTab("changes");
  }

  async function decide(decision: "accepted" | "rejected") {
    const k = key;
    hide();
    if (k) await exchange.decide([k], decision);
  }

  // the page moves under the buttons, or Claude starts working: they go
  $effect(() => {
    if (exchange.locked) hide();
  });
</script>

<svelte:document onpointerover={over} onpointerout={out} onscrollcapture={hide} onclick={pick} />

{#if key}
  <div
    class="chg-popover"
    style:left="{box.x}px"
    style:top="{box.y}px"
    role="toolbar"
    tabindex="-1"
    aria-label={t("Proposed change")}
    onpointerenter={() => {
      overButtons = true;
      clearTimeout(hideTimer);
    }}
    onpointerleave={() => {
      overButtons = false;
      later();
    }}
  >
    <button class="ok" title={t("Accept this change")} aria-label={t("Accept")} onclick={() => void decide("accepted")}><ActionIcon name="check" size={14} /></button>
    <button class="ko" title={t("Refuse this change (the original text is kept)")} aria-label={t("Refuse")} onclick={() => void decide("rejected")}><ActionIcon name="x" size={14} /></button>
  </div>
{/if}

<style>
  /* fixed, centred above the passage; the padding below overlaps the text a little so the pointer never leaves it */
  .chg-popover {
    position: fixed;
    z-index: 60;
    transform: translate(-50%, -100%);
    display: flex;
    gap: 4px;
    padding-bottom: 12px;
    margin-top: 3px;
  }
  button {
    width: 24px;
    height: 24px;
    border-radius: 0;
    display: grid;
    place-items: center;
    padding: 0; /* the default padding of a button is wider than the icon's room: it pushed the icon aside */
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    box-shadow: var(--shadow);
  }
  .ok:hover {
    color: var(--ok);
    border-color: var(--ok);
  }
  .ko:hover {
    color: var(--del-text);
    border-color: var(--del-text);
  }
  button :global(svg) {
    display: block;
    flex: none;
  }
</style>
