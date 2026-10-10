<script lang="ts">
  // The banner above the page when a chapter was changed directly while Claude was working, without going through the
  // proposals: the author can put the previous text back, or keep what was written.
  import { t, tn } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import * as api from "$lib/project/api";
  import { directEdits } from "$lib/stores/directEdits.svelte";
  import { undoDirectEdits } from "$lib/project/session";

  const files = $derived(directEdits.list.map((e) => `« ${e.filename} »`).join(", "));

  async function restore() {
    const message = t("Put back the text that these chapters had before Claude wrote in them? What Claude wrote directly will be lost.");
    if (await api.confirmAction(message, t("Restore"), t("Restore"))) await undoDirectEdits();
  }
</script>

{#if directEdits.list.length}
  <div class="direct-banner" role="alert">
    <Icon name="lock" size={15} class="icon" />
    <div class="msg">
      <b>{tn(directEdits.list.length, "A chapter was changed directly while Claude was working.", "{n} chapters were changed directly while Claude was working.")}</b>
      <div class="sub">{t("It did not go through the proposals: {files}.", { files })}</div>
    </div>
    <button class="btn primary" onclick={() => void restore()}>{t("Restore the previous text")}</button>
    <button class="btn" onclick={() => directEdits.clear()}>{t("Keep the changes")}</button>
  </div>
{/if}

<style>
  /* the same place as the banner of Claude's work: sticky inside the editor, flush with its edges */
  .direct-banner {
    position: sticky;
    top: -32px;
    z-index: 41;
    margin: -32px -20px 28px;
    padding: 10px 20px;
    display: flex;
    align-items: center;
    gap: 12px;
    background: color-mix(in srgb, var(--warn) 14%, var(--surface));
    color: var(--text);
    border-bottom: 1px solid color-mix(in srgb, var(--warn) 55%, transparent);
    font: 13px/1.4 var(--ui-font);
  }
  .direct-banner :global(.icon) {
    flex: none;
    color: var(--warn);
  }
  .msg {
    flex: 1;
    min-width: 0;
  }
  .msg b {
    font-weight: 600;
  }
  .sub {
    color: var(--muted);
    font-size: 12px;
    overflow-wrap: anywhere;
  }
</style>
