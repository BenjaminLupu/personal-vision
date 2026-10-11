<script lang="ts">
  // The bubble that shows the text of a note when the pointer rests on its call in the text (B11), with the mention that a click edits it.
  // The pointer is tracked by the editor of the scene (see SceneEditor.svelte); this only draws what the store says.
  import { t } from "$lib/i18n";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { plainText } from "$lib/project/inline";

  const bubbleText = $derived.by(() => {
    const b = notesPane.bubble;
    const shown = b ? notesPane.noteOf(b) : undefined;
    if (!shown) return null;
    const paragraphs = shown.paragraphs.map((p) => plainText(p)).filter((p) => p.trim() !== "");
    return paragraphs.length ? paragraphs : [t("(empty note)")];
  });
</script>

{#if notesPane.bubble && bubbleText}
  <div class="bubble" role="tooltip" style="left:clamp(190px, {notesPane.bubble.x}px, calc(100vw - 190px)); top:{notesPane.bubble.y}px">
    <div class="text">{#each bubbleText as paragraph}<p>{paragraph}</p>{/each}</div>
    <div class="hint">{t("Click to edit")}</div>
  </div>
{/if}

<style>
  .bubble {
    position: fixed;
    z-index: 30;
    transform: translate(-50%, calc(-100% - 8px));
    width: max-content;
    max-width: 380px;
    padding: 8px 12px;
    background: var(--paper);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.14);
    font-family: var(--text-font);
    font-size: 14px;
    line-height: 1.45;
    pointer-events: none;
  }
  /* the text of the note is cut after a few lines; the mention under it always stays */
  .text {
    max-height: 9.5em;
    overflow: hidden;
  }
  .hint {
    margin-top: 6px;
    font-family: var(--ui-font);
    font-size: 11px;
    color: var(--muted);
    text-align: center;
  }
  .bubble p {
    margin: 0 0 4px;
  }
  .bubble p:last-child {
    margin: 0;
  }
</style>
