<script lang="ts">
  import { t } from "$lib/i18n";
  import { doc } from "$lib/stores/document.svelte";
  import { TEXT_LANGUAGES } from "$lib/project/meta";
  import Icon from "$lib/components/Icon.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { bookmark } from "$lib/stores/bookmark.svelte";
  import * as api from "$lib/project/api";
  import { splitPath } from "$lib/project/recent";
  import { conformance, guessRoles, parseRoles, resolveTemplate, serializeRoles, templateName } from "$lib/export/template";

  // The Word template of the export: a copy of a .docx kept in the project, whose styles the export writes with.
  let template = $state<{ name: string; problems: string[] } | null>(null);
  async function loadTemplate() {
    if (!doc.project || !api.inTauri()) {
      template = null;
      return;
    }
    try {
      const info = await api.exportTemplate();
      if (!info) {
        template = null;
        return;
      }
      const roles = info.roles ? parseRoles(info.roles) : guessRoles(info.styles);
      template = { name: templateName(info.roles) || "export-template.docx", problems: conformance(resolveTemplate(info.styles, roles).report) };
    } catch (e) {
      template = { name: "", problems: [api.describeError(e)] };
    }
  }
  $effect(() => {
    void doc.project?.path;
    void loadTemplate();
  });
  async function chooseTemplate() {
    const path = await api.pickDocxFile();
    if (!path) return;
    if (template && !(await api.confirmAction(t("Replace the Word template of the project? The file of its styles is written again."), t("Replace"), t("Replace")))) return;
    try {
      const info = await api.chooseExportTemplate(path);
      const name = splitPath(path).name;
      if (info) await api.writeExportStyles(serializeRoles(guessRoles(info.styles), name));
      await loadTemplate();
      toast.show(t("“{name}” is now the Word template of the project.", { name }));
    } catch (e) {
      toast.show(t("The Word template cannot be used — {error}", { error: api.describeError(e) }));
    }
  }
  async function removeTemplate() {
    try {
      await api.removeExportTemplate();
      await loadTemplate();
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }

  // The folder of the project: its name, where it is, and two buttons (show it in the file manager, copy its path).
  const folder = $derived(doc.project ? splitPath(doc.project.path) : null);
  async function openFolder() {
    try {
      await api.openProjectFolder();
    } catch (e) {
      toast.show(api.describeError(e));
    }
  }
  async function copyPath() {
    if (!doc.project) return;
    try {
      await api.clipboardWrite(doc.project.path);
      toast.show(t("Path copied."));
    } catch (e) {
      toast.show(t("Clipboard not available — {error}", { error: api.describeError(e) }));
    }
  }

  const usable = $derived(doc.project !== null || doc.demo);
  // "Pas de chapitre" can be turned on when the project has a single chapter (it becomes the implicit one);
  // it can always be turned off.
  const noChaptersUsable = $derived(usable && (doc.noChapters || doc.canHaveNoChapters));
  const chaptersCount = $derived(doc.chapters.length);
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Project folder")}</div>
  <div class="folder">
    {#if folder && doc.project}
      <div class="folder-text" title={doc.project.path}>
        <span class="folder-name">{folder.name}</span>
        {#if folder.where}<span class="folder-where"><bdi>{folder.where}</bdi></span>{/if}
      </div>
    {:else}
      <div class="folder-text"><span class="option-hint">{t("No project open")}</span></div>
    {/if}
    <div class="folder-actions">
      <button class="folder-btn" title={t("Open the project folder")} aria-label={t("Open the project folder")} disabled={!doc.project} onclick={() => void openFolder()}>
        <Icon name="folder" size={16} />
      </button>
      <button class="folder-btn" title={t("Copy the path")} aria-label={t("Copy the path")} disabled={!doc.project} onclick={() => void copyPath()}>
        <Icon name="copy" size={16} />
      </button>
    </div>
  </div>
</div>

<div class="panel-section">
  <div class="panel-section-label">{t("General")}</div>

  <div class="option">
    <div class="option-text">
      <label for="opt-text-language" class="option-label">{t("Text language")}</label>
    </div>
    <select
      id="opt-text-language"
      class="lang-select"
      value={doc.language}
      title={usable ? t("Language of the text") : t("Open a project to set its options")}
      disabled={!usable}
      onchange={(e) => doc.setLanguage(e.currentTarget.value === "en" ? "en" : "fr")}
    >
      {#each TEXT_LANGUAGES as l (l.code)}
        <option value={l.code}>{l.label}</option>
      {/each}
    </select>
  </div>

  <div class="option">
    <div class="option-text">
      <span id="opt-spellcheck" class="option-label">{t("Spell checking")}</span>
      <span class="option-hint">{t("Underlines misspelled words, with the spell-checking languages of the system.")}</span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.spellcheck}
      aria-labelledby="opt-spellcheck"
      title={usable ? (doc.spellcheck ? t("Turn spell checking off") : t("Turn spell checking on")) : t("Open a project to set its options")}
      disabled={!usable}
      onclick={() => doc.setSpellcheck(!doc.spellcheck)}
    >
      <span class="knob"></span>
    </button>
  </div>

  <div class="option">
    <div class="option-text">
      <span id="opt-french-typography" class="option-label">{t("French typography as you type")}</span>
      <span class="option-hint">{t("Puts the no-break space before ; ! ? : as you type. Only for a text in French.")}</span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.frenchTypography}
      aria-labelledby="opt-french-typography"
      title={usable ? (doc.frenchTypography ? t("Turn French typography off") : t("Turn French typography on")) : t("Open a project to set its options")}
      disabled={!usable}
      onclick={() => doc.setFrenchTypography(!doc.frenchTypography)}
    >
      <span class="knob"></span>
    </button>
  </div>

</div>

<div class="panel-section">
  <div class="panel-section-label">{t("Counts")}</div>

  <div class="option">
    <div class="option-text">
      <span id="opt-count-signs" class="option-label">{t("Characters (incl. spaces)")}</span>
      <span class="option-hint">{t("Shown in the status bar and, if the count per chapter is on, beside each chapter.")}</span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.countSigns}
      aria-labelledby="opt-count-signs"
      title={usable ? (doc.countSigns ? t("Hide the count of characters") : t("Show the count of characters")) : t("Open a project to set its options")}
      disabled={!usable}
      onclick={() => doc.setCountSigns(!doc.countSigns)}
    >
      <span class="knob"></span>
    </button>
  </div>

  <div class="option">
    <div class="option-text">
      <span id="opt-count-words" class="option-label">{t("Words")}</span>
      <span class="option-hint">{t("Pieces of text between spaces that hold a letter or a digit. Counted on the same text as the characters.")}</span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.countWords}
      aria-labelledby="opt-count-words"
      title={usable ? (doc.countWords ? t("Hide the count of words") : t("Show the count of words")) : t("Open a project to set its options")}
      disabled={!usable}
      onclick={() => doc.setCountWords(!doc.countWords)}
    >
      <span class="knob"></span>
    </button>
  </div>
</div>

<div class="panel-section">
  <div class="panel-section-label">{t("Parts")}</div>

  <div class="option">
    <div class="option-text">
      <span id="opt-part-titles" class="option-label">{t("Part title")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("Not applicable: the project has no chapters.")}
        {:else if doc.partTitles}
          {t("Each part can have a title, after its number.")}
        {:else}
          {t("Titles of the parts are hidden: they stay in the files, but are not exported.")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.partTitles}
      aria-labelledby="opt-part-titles"
      title={usable ? (doc.partTitles ? t("Hide part titles") : t("Show part titles")) : t("Open a project to set its options")}
      disabled={!usable || doc.noChapters}
      onclick={() => doc.setPartTitles(!doc.partTitles)}
    >
      <span class="knob"></span>
    </button>
  </div>

  <div class="option">
    <div class="option-text">
      <span id="opt-part-counter" class="option-label">{t("Count per part")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("Not applicable: the project has no chapters.")}
        {:else}
          {t("Shows, discreetly beside the title of each part, its counts: its title and its chapters, up to the next part (as chosen above).")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.partCounter}
      aria-labelledby="opt-part-counter"
      title={usable ? (doc.partCounter ? t("Hide the parts' counts") : t("Show the parts' counts")) : t("Open a project to set its options")}
      disabled={!usable || doc.noChapters}
      onclick={() => doc.setPartCounter(!doc.partCounter)}
    >
      <span class="knob"></span>
    </button>
  </div>
</div>

<div class="panel-section">
  <div class="panel-section-label">{t("Chapters")}</div>

  <div class="option">
    <div class="option-text">
      <span id="opt-no-chapters" class="option-label">{t("No chapters")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("The text is a series of scenes (a short story): the chapter level is not shown.")}
        {:else if usable && !doc.canHaveNoChapters}
          {t("Possible when the project has only one chapter (it has {n}).", { n: chaptersCount })}
        {:else}
          {t("For a short story: the text is a series of scenes, without chapters.")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.noChapters}
      aria-labelledby="opt-no-chapters"
      title={!usable ? t("Open a project to set its options") : doc.noChapters ? t("Show the chapters") : t("Hide the chapter level")}
      disabled={!noChaptersUsable}
      onclick={() => doc.setNoChapters(!doc.noChapters)}
    >
      <span class="knob"></span>
    </button>
  </div>

  <div class="option">
    <div class="option-text">
      <span id="opt-chapter-titles" class="option-label">{t("Chapter title")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("Not applicable: the project has no chapters.")}
        {:else if doc.chapterTitles}
          {t("Each chapter can have a title, after its number.")}
        {:else}
          {t("Titles are hidden: they stay in the files, but are not exported.")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.chapterTitles}
      aria-labelledby="opt-chapter-titles"
      title={usable ? (doc.chapterTitles ? t("Hide chapter titles") : t("Show chapter titles")) : t("Open a project to set its options")}
      disabled={!usable || doc.noChapters}
      onclick={() => doc.setChapterTitles(!doc.chapterTitles)}
    >
      <span class="knob"></span>
    </button>
  </div>

  <div class="option">
    <div class="option-text">
      <span id="opt-chapter-counter" class="option-label">{t("Count per chapter")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("Not applicable: the project has no chapters.")}
        {:else}
          {t("Shows, discreetly beside the title of each chapter, its counts (as chosen above).")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.chapterCounter}
      aria-labelledby="opt-chapter-counter"
      title={usable ? (doc.chapterCounter ? t("Hide the chapters' counts") : t("Show the chapters' counts")) : t("Open a project to set its options")}
      disabled={!usable || doc.noChapters}
      onclick={() => doc.setChapterCounter(!doc.chapterCounter)}
    >
      <span class="knob"></span>
    </button>
  </div>
</div>

<div class="panel-section">
  <div class="panel-section-label">{t("Scenes")}</div>

  <div class="option">
    <div class="option-text">
      <span id="opt-scene-counter" class="option-label">{t("Count per scene")}</span>
      <span class="option-hint">{t("Shows, discreetly beside the title of each scene (and on the frame of a raw text), its counts (as chosen above).")}</span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.sceneCounter}
      aria-labelledby="opt-scene-counter"
      title={usable ? (doc.sceneCounter ? t("Hide the scenes' counts") : t("Show the scenes' counts")) : t("Open a project to set its options")}
      disabled={!usable}
      onclick={() => doc.setSceneCounter(!doc.sceneCounter)}
    >
      <span class="knob"></span>
    </button>
  </div>
</div>

<div class="panel-section">
  <div class="panel-section-label">{t("Word export")}</div>
  <div class="option">
    <div class="option-text">
      <span class="option-label">{t("Word template")}</span>
      <span class="option-hint">
        {#if !template}
          {t("None: the export uses the default styles of Word. Choose a .docx whose styles the export will use (the numbers of the chapters and scenes are then Word's).")}
        {:else}
          {t("“{name}”: the export uses its styles. The file resources/export-styles.yaml, in the project folder, says which style is used for each part.", { name: template.name })}
        {/if}
      </span>
      {#if template && template.problems.length}
        <span class="option-hint problems">
          {#each template.problems as problem}<span>{problem}</span>{/each}
        </span>
      {/if}
    </div>
    <div class="template-actions">
      <button class="btn" disabled={!usable} onclick={() => void chooseTemplate()}>{template ? t("Replace…") : t("Choose…")}</button>
      {#if template}<button class="btn" onclick={() => void removeTemplate()}>{t("Remove")}</button>{/if}
    </div>
  </div>
</div>

<style>
  .template-actions {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .problems {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 4px;
    color: var(--warn);
  }
  .folder {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .folder-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .folder-name {
    font-weight: 600;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* a long path loses its beginning, not its end: the ellipsis is on the left */
  .folder-where {
    color: var(--muted);
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    direction: rtl;
    text-align: left;
  }
  .folder-where :global(bdi) {
    direction: ltr;
    unicode-bidi: isolate;
  }
  .folder-actions {
    flex: none;
    display: flex;
    gap: 4px;
  }
  .folder-btn {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border: 1px solid var(--border);
    background: var(--surface);
    border-radius: var(--radius);
    color: var(--muted);
    cursor: pointer;
  }
  .folder-btn:hover:not(:disabled) {
    color: var(--text);
    background: var(--hover);
  }
  .folder-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .option + .option {
    margin-top: 16px;
  }
  .option-text {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .option-label {
    color: var(--text);
    font-weight: 600;
  }
  .option-hint {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.35;
  }
  .lang-select {
    flex: none;
    width: auto; /* not the full width that the other fields of the application take */
    min-width: 7.5rem;
    font: inherit;
    font-size: 12px;
    color: var(--text);
    background: var(--surface, transparent);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 4px 6px;
  }
  .lang-select:disabled {
    opacity: 0.5;
  }
</style>
