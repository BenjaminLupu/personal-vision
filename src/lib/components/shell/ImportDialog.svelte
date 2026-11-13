<script lang="ts">
  // The window of the import (BACKLOG.md, B28 to B31, B71): the Word document, the role of each of its styles (listed once the
  // document is chosen) and the folder of the new project, with the buttons Import and Cancel.
  import { t } from "$lib/i18n";
  import { importDialog as d } from "$lib/stores/importDialog.svelte";
  import { performImport } from "$lib/project/session";
  import { splitPath } from "$lib/project/recent";
  import * as api from "$lib/project/api";
  import { canonicalStyle } from "$lib/import/styleMap";
  import { ROLE_CHOICES, hasStructure, type RoleChoice } from "$lib/import/styleRoles";

  let firstButton: HTMLButtonElement | undefined = $state();
  $effect(() => {
    if (d.open) firstButton?.focus();
  });

  /** What a role is called in the list. */
  const roleLabel = (role: RoleChoice): string => {
    switch (role) {
      case "text":
        return t("Plain text");
      case "title":
        return t("Title of the book");
      case "part":
        return t("Part");
      case "chapter":
        return t("Chapter");
      case "chapter-title":
        return t("Chapter title (line of its own)");
      case "unnumbered":
        return t("Unnumbered chapter");
      case "sceneless":
        return t("Text without scenes");
      case "scene":
        return t("Scene");
      case "epigraph":
        return t("Epigraph");
    }
  };

  /** The name of a style as Word shows it, in the language of the window, for the styles that Word names itself. */
  const shown = (name: string): string => {
    const n = canonicalStyle(name);
    const heading = /^heading ([1-9])$/.exec(n);
    if (heading) return t("Heading {n}", { n: heading[1] });
    return n === "title" ? t("Title") : name;
  };

  async function run() {
    if (!d.ready || !d.docx || !d.folder) return;
    d.busy = true;
    d.error = null;
    const result = await performImport({ docx: d.docx, folder: d.folder, styleMap: d.styleMap() });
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
          <button class="btn" bind:this={firstButton} disabled={d.busy || d.reading} onclick={() => void d.pickDocx()}>{t("Choose a file…")}</button>
        </div>
      </div>

      {#if d.reading}
        <div class="line"><span class="busy-read">{t("Reading the document…")}</span></div>
      {:else if d.rows}
        <div class="line">
          <div class="label">{t("Styles of the document")}</div>
          <div class="hint">{t("Give a role to each style. A paragraph of asterisks alone (“*” or “***”) is an asterism, whatever its style.")}</div>
          <div class="styles" role="table" aria-label={t("Styles of the document")}>
            <div class="srow head" role="row">
              <span role="columnheader">{t("Style")}</span>
              <span class="num" role="columnheader">{t("Paragraphs")}</span>
              <span role="columnheader"></span>
            </div>
            {#each d.rows as row (row.name)}
              <div class="srow" role="row">
                <span class="sname" role="cell" title={row.name}>
                  {shown(row.name)}
                  {#if row.toCheck}<span class="check-badge">{t("to check")}</span>{/if}
                </span>
                <span class="num" role="cell">{row.count}</span>
                <span role="cell">
                  <select aria-label={t("Role of the style {name}", { name: shown(row.name) })} value={row.role} disabled={d.busy} onchange={(e) => d.setRole(row.name, e.currentTarget.value as RoleChoice)}>
                    {#each ROLE_CHOICES as role (role)}
                      <option value={role}>{roleLabel(role)}</option>
                    {/each}
                  </select>
                </span>
              </div>
            {/each}
          </div>
          {#if !hasStructure(d.rows)}<div class="caution">{t("No style is a chapter or a scene: the text will be imported as one raw text, without chapters.")}</div>{/if}
        </div>
      {/if}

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
    max-height: calc(100vh - 32px);
    overflow-y: auto;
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
  /* a button that cannot be used yet (Import before the document and the folder are chosen) looks so, and does not light up */
  .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .btn:disabled:hover {
    border-color: var(--border);
    color: inherit;
    filter: none;
  }
  .btn.primary:disabled:hover {
    border-color: var(--accent);
    color: var(--on-accent);
  }
  .busy-read {
    color: var(--muted);
    font-style: italic;
  }
  .styles {
    margin-top: 6px;
    max-height: 240px;
    overflow-y: auto;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--paper);
  }
  .srow {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 64px 210px;
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
  }
  .srow + .srow {
    border-top: 1px solid var(--border);
  }
  .srow.head {
    position: sticky;
    top: 0;
    z-index: 1;
    padding-block: 5px;
    background: var(--surface);
    color: var(--muted);
    font-size: 12px;
  }
  .sname {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text);
  }
  .check-badge {
    margin-left: 6px;
    color: var(--warn);
    font-size: 11px;
  }
  .num {
    text-align: right;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  select {
    width: 100%;
    padding: 4px 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--canvas);
    color: var(--text);
    font: inherit;
  }
  select:focus {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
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
