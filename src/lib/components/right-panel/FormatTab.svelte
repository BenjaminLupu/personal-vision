<script lang="ts">
    import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { runStructure } from "$lib/project/structure";
  import { tick } from "svelte";

  // Astérisme (GUIDE.md, B6): the scene at the cursor is cut in two there, with an asterism between.
  async function asterism() {
    activeEditor.flushAll();
    const cut = activeEditor.splitAtCursor();
    if (!cut) {
      toast.show("Placez d’abord le curseur dans le texte.");
      return;
    }
    const res = await runStructure({ kind: "insert-asterism", id: cut.sceneId, before: cut.before, after: cut.after });
    if (res?.focusId) {
      await tick(); // the editors of the two scenes are built
      activeEditor.focusStart(res.focusId);
    }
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
      class="format-btn"
      title="Astérisme : coupe la scène au curseur et place un « * » entre les deux parties"
      aria-label="Astérisme"
      onmousedown={keepFocus}
      onclick={() => void asterism()}>*</button
    >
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
</style>
