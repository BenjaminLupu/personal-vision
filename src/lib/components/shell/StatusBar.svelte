<script lang="ts">
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { formatState } from "$lib/stores/formatState.svelte";
  import { doc } from "$lib/stores/document.svelte";

  const charCount = $derived(doc.signCount.toLocaleString("fr-FR"));
</script>

<footer class="statusbar">
  <span class="status-item"><b>{charCount}</b>&nbsp;{t("signes (espaces comprises)")}</span>
  <div class="group">
    <span class="status-item zoom" title={t("Zoom de lecture")}>
      <button class="zoom-btn" title={t("Réduire le zoom")} aria-label={t("Réduire le zoom")} disabled={formatState.screenZoom <= 80} onclick={() => formatState.zoomDown()}>–</button>
      <span class="zoom-value">{formatState.screenZoom} %</span>
      <button class="zoom-btn" title={t("Agrandir le zoom")} aria-label={t("Agrandir le zoom")} disabled={formatState.screenZoom >= 150} onclick={() => formatState.zoomUp()}>+</button>
    </span>
    <span class="status-item"><Icon name="wifi" size={14} style="margin-right:6px" />{t("Connecté")}</span>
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
