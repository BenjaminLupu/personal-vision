<script lang="ts">
  import { t } from "$lib/i18n";
  // The new title that a proposal brings, in green after the title it replaces. It can be corrected where it stands: the correction goes to
  // the exchange store (which keeps it with the decisions) and is what is written when the proposal is accepted. A title is plain text.
  import { exchange, type PendingChange } from "$lib/stores/exchange.svelte";

  let { item }: { item: PendingChange } = $props();

  const SYNC_MS = 250;
  let el: HTMLSpanElement | undefined = $state();
  let timer: ReturnType<typeof setTimeout> | undefined;

  // The text is written in the element, not bound: what is typed must not be written again under the cursor. It is set for this proposal
  // (and again when the correction comes from elsewhere: the proposed text restored).
  $effect(() => {
    void item.key;
    void exchange.editRev;
    const text = item.change.after;
    if (el && el.textContent !== text && document.activeElement !== el) el.textContent = text;
  });

  function report() {
    clearTimeout(timer);
    timer = undefined;
    if (el) exchange.setEdit(item.key, (el.textContent ?? "").replace(/\s*\n\s*/g, " "));
  }
</script>

<span
  bind:this={el}
  class="chg-ins title-new"
  contenteditable={exchange.locked ? "false" : "plaintext-only"}
  role="textbox"
  tabindex="0"
  aria-label={t("Proposed title")}
  spellcheck="false"
  oninput={() => {
    clearTimeout(timer);
    timer = setTimeout(report, SYNC_MS);
  }}
  onfocus={() => (exchange.editFlusher = report)}
  onblur={() => {
    report();
    if (exchange.editFlusher === report) exchange.editFlusher = null;
  }}
  onkeydown={(e) => {
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      el?.blur();
    }
  }}
></span>

<style>
  .title-new {
    color: var(--ins-text);
    margin-left: 0.45em;
    font-weight: inherit;
    cursor: text;
    outline: none;
  }
  /* a title emptied by the correction would leave nothing to click on */
  .title-new:empty {
    display: inline-block;
    min-width: 1.5em;
  }
</style>
