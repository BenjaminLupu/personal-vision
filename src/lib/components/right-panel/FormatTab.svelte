<script lang="ts">
  import { formatState } from "$lib/stores/formatState.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { editorCursor } from "$lib/stores/editorCursor.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { runStructure } from "$lib/project/structure";
  import { tick } from "svelte";

  // Cp / Sc (GUIDE.md): the line at the cursor becomes a chapter title or a scene
  // title, and the text after it goes under it. A structure operation, like the
  // ones in the navigation: files are rewritten and everything is renumbered.
  async function transformLine(kind: "chapter" | "scene") {
    activeEditor.flushAll();
    const cut = editorCursor.isSet ? activeEditor.splitAtCursor() : null;
    if (!cut) {
      toast.show("Placez d’abord le curseur dans le texte.");
      return;
    }
    const res = await runStructure({ kind: kind === "chapter" ? "split-chapter" : "split-scene", id: cut.sceneId, title: cut.title, before: cut.before, after: cut.after });
    if (!res) return;
    if (res.focusId) {
      await tick(); // the new scene's editor is built
      activeEditor.focusStart(res.focusId);
    }
    toast.show(`Ligne transformée en titre de ${kind === "chapter" ? "chapitre" : "scène"} — numérotation mise à jour.`);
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
      onclick={() => transformLine("chapter")}>Cp</button
    >
    <button
      class="format-btn two-char"
      title="Transformer la ligne où se trouve le curseur en titre de scène"
      aria-label="Titre de scène"
      onmousedown={keepFocus}
      onclick={() => transformLine("scene")}>Sc</button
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
