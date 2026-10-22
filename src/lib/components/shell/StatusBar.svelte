<script lang="ts">
  import { t, tn } from "$lib/i18n";
  import { formatState } from "$lib/stores/formatState.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { settings } from "$lib/stores/settings.svelte";

  const format = (n: number) => n.toLocaleString(settings.language === "en" ? "en-US" : "fr-FR");
  const charCount = $derived(format(doc.signCount));
  // (the words are counted only when they are shown)
  const wordCount = $derived(doc.countWords ? doc.wordCount : 0);
</script>

<footer class="statusbar">
  <span class="status-item">
    {#if doc.countSigns}<span><b>{charCount}</b>&nbsp;{t("characters (incl. spaces)")}</span>{/if}
    {#if doc.countSigns && doc.countWords}<span class="sep">·</span>{/if}
    {#if doc.countWords}<span><b>{format(wordCount)}</b>&nbsp;{tn(wordCount, "word", "words")}</span>{/if}
  </span>
  <div class="group">
    <span class="status-item zoom" title={t("Reading zoom")}>
      <button class="zoom-btn" title={t("Zoom out")} aria-label={t("Zoom out")} disabled={formatState.screenZoom <= 80} onclick={() => formatState.zoomDown()}>–</button>
      <span class="zoom-value">{formatState.screenZoom} %</span>
      <button class="zoom-btn" title={t("Zoom in")} aria-label={t("Zoom in")} disabled={formatState.screenZoom >= 150} onclick={() => formatState.zoomUp()}>+</button>
    </span>
  </div>
</footer>

<style>
  .statusbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 12px;
    background: var(--panel);
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 12px;
  }
  .statusbar .group {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .status-item {
    display: inline-flex;
    align-items: center;
  }
  .sep {
    margin: 0 8px;
  }
  .zoom {
    gap: 2px;
  }
  .zoom-value {
    min-width: 42px;
    text-align: center;
  }
  .zoom-btn {
    width: 18px;
    height: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
    color: var(--muted);
    font-size: 14px;
    line-height: 1;
  }
  .zoom-btn:hover:not(:disabled) {
    background: var(--hover);
    color: var(--text);
  }
  .zoom-btn:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .status-item b {
    color: var(--text);
    font-weight: 600;
    margin: 0 3px;
  }
</style>
