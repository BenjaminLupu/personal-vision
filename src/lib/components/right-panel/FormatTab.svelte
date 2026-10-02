<script lang="ts">
  import { formatState } from "$lib/stores/formatState.svelte";
  import { editorCursor } from "$lib/stores/editorCursor.svelte";
  import { toast } from "$lib/stores/toast.svelte";

  // Cp/Sc: transform the line under the cursor into a chapter/scene title.
  // Paper is still static text in Phase 1 (no ProseMirror yet — see
  // PLAN-DEV.md, phase 3), so this confirms the action in the popin instead
  // of actually splitting the scene, exactly like the mockup it's ported from.
  function transformLine(label: string) {
    if (!editorCursor.isSet) {
      toast.show("Cliquez d’abord dans un paragraphe pour y placer le curseur.");
      return;
    }
    toast.show("→ Transformé en " + label + " — numérotation et navigation mises à jour.");
  }
</script>

<div class="panel-section">
  <div class="panel-section-label">Style du texte</div>
  <div class="format-buttons">
    <button
      class="format-btn"
      style="font-weight:700"
      title="Gras"
      aria-pressed={formatState.bold}
      aria-label="Gras"
      onclick={() => formatState.toggleBold()}>G</button
    >
    <button
      class="format-btn"
      style="font-style:italic"
      title="Italique"
      aria-pressed={formatState.italic}
      aria-label="Italique"
      onclick={() => formatState.toggleItalic()}>I</button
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
      onclick={() => transformLine("titre de chapitre")}>Cp</button
    >
    <button
      class="format-btn two-char"
      title="Transformer la ligne où se trouve le curseur en titre de scène"
      aria-label="Titre de scène"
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
