<script lang="ts">
  import { t } from "$lib/i18n";
    import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { runStructure } from "$lib/project/structure";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { tick } from "svelte";

  // Astérisme (GUIDE.md, B6): the scene at the cursor is cut in two there, with an asterism between.
  async function asterism() {
    activeEditor.flushAll();
    const cut = activeEditor.splitAtCursor();
    if (!cut) {
      toast.show(t("Placez d’abord le curseur dans le texte."));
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
    if (!activeEditor.toggle(kind)) toast.show(t("Placez d’abord le curseur dans le texte."));
  };
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Style du texte")}</div>
  {#if exchange.locked}<div class="lock-note">{t("La mise en forme attend la fin du travail de Claude.")}</div>{/if}
  <div class="format-buttons">
    <button
      class="format-btn"
      style="font-weight:700"
      title={t("Gras")}
      aria-pressed={activeEditor.strong}
      aria-label={t("Gras")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => format("strong")}>G</button
    >
    <button
      class="format-btn"
      style="font-style:italic"
      title={t("Italique")}
      aria-pressed={activeEditor.em}
      aria-label={t("Italique")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => format("em")}>I</button
    >
  </div>
</div>
<div class="panel-section">
  <div class="panel-section-label">{t("Structure")}</div>
  <div class="format-buttons">
    <button
      class="format-btn"
      title={t("Astérisme : coupe la scène au curseur et place un « * » entre les deux parties")}
      aria-label={t("Astérisme")}
      disabled={exchange.locked}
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
  .format-btn:disabled {
    opacity: 0.4;
    pointer-events: none;
  }
  .lock-note {
    font-size: 12px;
    color: var(--muted);
    font-style: italic;
  }
  .format-btn[aria-pressed="true"] {
    background: var(--accent-soft);
    color: var(--accent);
    border-color: var(--accent);
  }
</style>
