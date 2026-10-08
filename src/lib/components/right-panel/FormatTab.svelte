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
      toast.show(t("Put the cursor in the text first."));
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
    if (!activeEditor.toggle(kind)) toast.show(t("Put the cursor in the text first."));
  };
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Text style")}</div>
  {#if exchange.locked}<div class="lock-note">{t("Formatting waits until Claude has finished.")}</div>{/if}
  <div class="format-buttons">
    <button
      class="format-btn"
      style="font-weight:700"
      title={t("Bold")}
      aria-pressed={activeEditor.strong}
      aria-label={t("Bold")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => format("strong")}>G</button
    >
    <button
      class="format-btn"
      style="font-style:italic"
      title={t("Italic")}
      aria-pressed={activeEditor.em}
      aria-label={t("Italic")}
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
      title={t("Asterism")}
      aria-label={t("Asterism")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => void asterism()}>*</button
    >
    <button
      class="format-btn"
      title={t("Footnote")}
      aria-label={t("Footnote")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => {
        if (!activeEditor.insertNote()) toast.show(t("Put the cursor in the text first."));
      }}>¹</button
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
