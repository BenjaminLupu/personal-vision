<script lang="ts">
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
