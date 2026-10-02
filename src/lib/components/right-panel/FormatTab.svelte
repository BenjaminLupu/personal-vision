<script lang="ts">
  import { formatState } from "$lib/stores/formatState.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { toast } from "$lib/stores/toast.svelte";

  // Buttons must not take the focus away from the text they act on.
  const keepFocus = (e: MouseEvent) => e.preventDefault();
  const format = (kind: "strong" | "em") => {
    if (!activeEditor.toggle(kind)) toast.show("Placez d’abord le curseur dans le texte.");
  };
</script>

<div class="panel-section">
  <div class="panel-section-label">Style du texte</div>
  <div class="format-buttons">
    <button
      class="format-btn"
      style="font-weight:700"
      title="Gras"
      aria-pressed={activeEditor.strong}
      aria-label="Gras"
      onmousedown={keepFocus}
      onclick={() => format("strong")}>G</button
    >
    <button
      class="format-btn"
      style="font-style:italic"
      title="Italique"
      aria-pressed={activeEditor.em}
      aria-label="Italique"
      onmousedown={keepFocus}
      onclick={() => format("em")}>I</button
    >
  </div>
</div>
<div class="panel-section">
  <div class="panel-section-label">Taille à l’écran</div>
  <div class="font-size-row">
    <button class="round-btn sm" title="Réduire la taille affichée" aria-label="Réduire" onclick={() => formatState.zoomDown()}>–</button>
    <span class="value">{formatState.screenZoom} %</span>
    <button class="round-btn sm" title="Agrandir la taille affichée" aria-label="Agrandir" onclick={() => formatState.zoomUp()}>+</button>
  </div>
</div>

<style>
  .format-buttons {
    display: flex;
    gap: 6px;
  }
  .format-btn {
    width: 36px;
    height: 32px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 15px;
  }
  .format-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .format-btn[aria-pressed="true"] {
    background: var(--accent-soft);
    color: var(--accent);
    border-color: var(--accent);
  }
  .font-size-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .font-size-row .value {
    min-width: 42px;
    text-align: center;
    color: var(--text);
    font-size: 13px;
  }
</style>
