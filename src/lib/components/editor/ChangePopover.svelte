<script lang="ts">
  import { t } from "$lib/i18n";
  // The two small buttons (validate / refuse) that appear, always in the same place — centred just above
  // the first line of the modification — when the pointer is on a proposed modification. They stay a moment
  // after the pointer leaves, so they can be reached. Not shown while Claude works on the text.
  import Icon from "$lib/components/Icon.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";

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

<svelte:document onpointerover={over} onpointerout={out} onscrollcapture={hide} />

{#if key}
  <div
    class="chg-popover"
    style:left="{box.x}px"
    style:top="{box.y}px"
    role="toolbar"
    tabindex="-1"
    aria-label={t("Modification proposée")}
    onpointerenter={() => {
      overButtons = true;
      clearTimeout(hideTimer);
    }}
    onpointerleave={() => {
      overButtons = false;
      later();
    }}
  >
    <button class="ok" title={t("Valider cette modification")} aria-label={t("Valider")} onclick={() => void decide("accepted")}><Icon name="check" size={13} strokeWidth={2.4} /></button>
    <button class="ko" title={t("Refuser cette modification (le texte d’origine est conservé)")} aria-label={t("Refuser")} onclick={() => void decide("rejected")}><Icon name="x" size={13} strokeWidth={2.4} /></button>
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
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    padding: 0; /* the default padding of a button is wider than the icon's room: it pushed the icon aside */
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    box-shadow: var(--shadow);
  }
  .ok {
    color: var(--ok);
    border-color: var(--ok);
  }
  .ok:hover {
    background: var(--ok);
    color: #fff;
  }
  .ko:hover {
    background: #c42b1c;
    border-color: #c42b1c;
    color: #fff;
  }
  button :global(svg) {
    display: block;
    flex: none;
  }
</style>
