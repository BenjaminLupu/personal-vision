<script lang="ts">
  import { formatState } from "$lib/stores/formatState.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { editorCursor } from "$lib/stores/editorCursor.svelte";
  import { toast } from "$lib/stores/toast.svelte";

  // Cp/Sc split a scene and renumber, which writes several files: that is a
  // structure operation, planned for phase 4 (see PLAN-DEV.md). The buttons
  // are in place but say so instead of pretending.
  function transformLine(label: string) {
    if (!editorCursor.isSet) {
      toast.show("Placez d’abord le curseur dans le texte.");
      return;
    }
    toast.show(`Transformer la ligne en ${label} : prévu en phase 4 (opérations de structure).`);
  }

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
  <div class="panel-section-label">Structure</div>
  <div class="format-buttons">
    <button
      class="format-btn two-char"
      title="Transformer la ligne où se trouve le curseur en titre de chapitre"
      aria-label="Titre de chapitre"
      onmousedown={keepFocus}
      onclick={() => transformLine("titre de chapitre")}>Cp</button
    >
    <button
      class="format-btn two-char"
      title="Transformer la ligne où se trouve le curseur en titre de scène"
      aria-label="Titre de scène"
      onmousedown={keepFocus}
      onclick={() => transformLine("titre de scène")}>Sc</button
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
  .format-btn.two-char {
    width: auto;
    min-width: 36px;
    padding: 0 10px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.01em;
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
