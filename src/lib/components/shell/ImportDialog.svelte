<script lang="ts">
  // The window of the import (BACKLOG.md, B28 to B31): the Word document, the file of correspondence of the styles
  // (optional) and the folder of the new project, on three lines, with the buttons Import and Cancel.
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { importDialog as d } from "$lib/stores/importDialog.svelte";
  import { performImport } from "$lib/project/session";
  import { splitPath } from "$lib/project/recent";
  import * as api from "$lib/project/api";

  let firstButton: HTMLButtonElement | undefined = $state();
  $effect(() => {
    if (d.open) firstButton?.focus();
  });

  async function run() {
    if (!d.ready || !d.docx || !d.folder) return;
    d.busy = true;
    d.error = null;
    const result = await performImport({ docx: d.docx, folder: d.folder, styleMap: d.styleMap && !d.styleMapError ? d.styleMap : null, revisions: d.revisions });
    d.busy = false;
    if ("error" in result) {
      d.error = result.error;
      return;
    }
    d.open = false;
    await api.showMessage(result.summary, t("Import report"));
  }

  function onkeydown(e: KeyboardEvent) {
    if (!d.open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      d.close();
    }
  }
</script>

<svelte:window {onkeydown} />

{#if d.open}
  <div class="overlay" role="presentation" onmousedown={(e) => e.target === e.currentTarget && d.close()}>
    <!-- Tab moves the focus here: it is not the key of the side panels in this window -->
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="import-title" tabindex="-1" onkeydown={(e) => e.key === "Tab" && e.stopPropagation()}>
      <h2 id="import-title">{t("Import a Word document")}</h2>

      <div class="line">
        <div class="label">{t("Word document")}</div>
        <div class="pick">
          <div class="chosen" title={d.docx ?? undefined}>
            {#if d.docx}
              {@const s = splitPath(d.docx)}
              <span class="name">{s.name}</span>{#if s.where}<span class="where"><bdi>{s.where}</bdi></span>{/if}
            {:else}
              <span class="none">{t("Not chosen yet")}</span>
            {/if}
          </div>
          <button class="btn" bind:this={firstButton} disabled={d.busy} onclick={() => void d.pickDocx()}>{t("Choose a file…")}</button>
        </div>
      </div>

      <div class="line">
        <div class="label">{t("File of correspondence (optional)")}</div>
        <div class="hint">{t("Says which styles are the title of the book, the chapters, the scenes and the asterisms.")}</div>
        <div class="pick">
          <div class="chosen" title={d.styleMap?.file}>
            {#if d.styleMap}
              {@const s = splitPath(d.styleMap.file)}
              <span class="name">{s.name}</span>{#if s.where}<span class="where"><bdi>{s.where}</bdi></span>{/if}
            {:else}
              <span class="none">{t("None: the styles of Word are used")}</span>
            {/if}
          </div>
          {#if d.styleMap}
            <button class="x" title={t("Remove the file of correspondence")} aria-label={t("Remove the file of correspondence")} disabled={d.busy} onclick={() => d.clearStyleMap()}>
              <Icon name="x" size={14} />
            </button>
          {/if}
          <button class="btn" disabled={d.busy} onclick={() => void d.pickStyleMap()}>{t("Choose a file…")}</button>
        </div>
        {#if d.styleMapError}<div class="problem">{t("The file of correspondence cannot be used: {error}", { error: d.styleMapError })}</div>{/if}
        {#each d.styleMap?.problems ?? [] as problem}<div class="caution">{t("In the file of correspondence: {problem}.", { problem })}</div>{/each}
      </div>

      <div class="line">
        <div class="label">{t("Project folder")}</div>
        <div class="hint">{t("An empty folder (the box lets you create one).")}</div>
        <div class="pick">
          <div class="chosen" title={d.folder ?? undefined}>
            {#if d.folder}
              {@const s = splitPath(d.folder)}
              <span class="name">{s.name}</span>{#if s.where}<span class="where"><bdi>{s.where}</bdi></span>{/if}
            {:else}
              <span class="none">{t("Not chosen yet")}</span>
            {/if}
          </div>
          <button class="btn" disabled={d.busy} onclick={() => void d.pickFolder(t("Import: choose an empty folder for the new project"))}>{t("Choose a folder…")}</button>
        </div>
      </div>

      <div class="line">
        <label class="check">
          <input type="checkbox" bind:checked={d.revisions} disabled={d.busy} />
          <span class="label">{t("Keep the tracked changes as proposals")}</span>
        </label>
        <div class="hint">{t("The text imported is the text before the changes, and each change waits in the Changes tab, to accept or refuse. Without it, the changes are accepted: the text is the final text.")}</div>
      </div>

      {#if d.error}<div class="problem" role="alert">{d.error}</div>{/if}

      <div class="actions">
        {#if d.busy}<span class="busy">{t("Importing…")}</span>{/if}
        <button class="btn" disabled={d.busy} onclick={() => d.close()}>{t("Cancel")}</button>
        <button class="btn primary" disabled={!d.ready} onclick={() => void run()}>{t("Import")}</button>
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
    width: min(580px, calc(100vw - 48px));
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
  .line + .line {
    margin-top: 14px;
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
    color: var(--muted);
    font-size: 12px;
    line-height: 1.35;
  }
  .pick {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
  }
  .chosen {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 5px 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--paper);
    line-height: 1.3;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text);
  }
  .where {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    color: var(--muted);
    direction: rtl; /* a long path loses its beginning, not its end */
    text-align: left;
  }
  .where :global(bdi) {
    direction: ltr;
    unicode-bidi: isolate;
  }
  .none {
    color: var(--faint);
    font-style: italic;
  }
  .x {
    display: grid;
    place-items: center;
    flex: none;
    width: 26px;
    height: 26px;
    border: none;
    background: none;
    border-radius: var(--radius);
    color: var(--muted);
    cursor: pointer;
  }
  .x:hover:not(:disabled) {
    background: var(--hover);
    color: var(--text);
  }
  .problem {
    margin-top: 6px;
    color: var(--del-text);
    font-size: 12px;
  }
  .caution {
    margin-top: 6px;
    color: var(--warn);
    font-size: 12px;
  }
  .actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 20px;
  }
  .busy {
    margin-right: auto;
    color: var(--muted);
    font-style: italic;
  }
</style>
