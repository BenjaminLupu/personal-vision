<script lang="ts">
  // The window of the export (BACKLOG.md, B38), shown when proposals are waiting: they can go in the Word document as
  // tracked changes (those of Claude, those of a Word document, or both), their reasons as comments.
  import { t, tn } from "$lib/i18n";
  import { exportDialog as d } from "$lib/stores/exportDialog.svelte";

  let firstInput: HTMLInputElement | undefined = $state();
  $effect(() => {
    if (d.open) firstInput?.focus();
  });

  function onkeydown(e: KeyboardEvent) {
    if (!d.open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      d.cancel();
    }
  }
</script>

<svelte:window {onkeydown} />

{#if d.open}
  <div class="overlay" role="presentation" onmousedown={(e) => e.target === e.currentTarget && d.cancel()}>
    <!-- Tab moves the focus here: it is not the key of the side panels in this window -->
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="export-title" tabindex="-1" onkeydown={(e) => e.key === "Tab" && e.stopPropagation()}>
      <h2 id="export-title">{t("Export (.docx)")}</h2>

      <div class="line">
        <label class="check">
          <input type="checkbox" bind:this={firstInput} bind:checked={d.include} />
          <span class="label">{t("Include the waiting proposals as tracked changes")}</span>
        </label>
        <div class="hint">{t("In Word, each proposal is a tracked change with its author and its date. The text itself is not changed.")}</div>
      </div>

      {#if d.include}
        <div class="sub">
          {#if d.claude > 0}
            <label class="check">
              <input type="checkbox" bind:checked={d.withClaude} />
              <span>{tn(d.claude, "{n} proposal from Claude", "{n} proposals from Claude")}</span>
            </label>
          {/if}
          {#if d.word > 0}
            <label class="check">
              <input type="checkbox" bind:checked={d.withWord} />
              <span>{tn(d.word, "{n} proposal from a Word document", "{n} proposals from a Word document")}</span>
            </label>
          {/if}
          {#if d.reasons}
            <label class="check">
              <input type="checkbox" bind:checked={d.comments} />
              <span>{t("Put the reasons in comments")}</span>
            </label>
          {/if}
        </div>
        <div class="hint">{t("Only the changes inside a paragraph are written for now: whole paragraphs, titles and notes are left out.")}</div>
        {#if d.lost > 0}
          <div class="caution">{tn(d.lost, "{n} proposal no longer fits the text: it is not exported.", "{n} proposals no longer fit the text: they are not exported.")}</div>
        {/if}
      {/if}

      <div class="actions">
        <button class="btn" onclick={() => d.cancel()}>{t("Cancel")}</button>
        <button class="btn primary" onclick={() => d.confirm()}>{t("Export")}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.35);
  }
  .dialog {
    width: min(520px, calc(100vw - 48px));
    padding: 20px 24px 18px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: var(--shadow);
    outline: none;
  }
  h2 {
    margin: 0 0 14px;
    font-size: 17px;
    font-weight: 600;
    color: var(--text);
  }
  .label {
    font-weight: 600;
    color: var(--text);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }
  .check input {
    accent-color: var(--accent);
    margin: 0;
  }
  .hint {
    margin-top: 2px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.35;
  }
  .sub {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 12px 0 8px 26px;
  }
  .caution {
    margin-top: 8px;
    color: var(--warn);
    font-size: 12px;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 20px;
  }
</style>
