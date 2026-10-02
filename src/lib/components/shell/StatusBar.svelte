<script lang="ts">
  import Icon from "$lib/components/Icon.svelte";
  import { formatState } from "$lib/stores/formatState.svelte";
  import { doc } from "$lib/stores/document.svelte";

  const charCount = $derived(doc.signCount.toLocaleString("fr-FR"));
</script>

<footer class="statusbar">
  <span class="status-item"><b>{charCount}</b>&nbsp;signes (espaces comprises)</span>
  <div class="group">
    <span class="status-item" title="Zoom de lecture (onglet Mise en forme)">{formatState.screenZoom} %</span>
    <span class="status-item"><Icon name="wifi" size={14} style="margin-right:6px" />Connecté</span>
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
  .status-item b {
    color: var(--text);
    font-weight: 600;
    margin: 0 3px;
  }
</style>
