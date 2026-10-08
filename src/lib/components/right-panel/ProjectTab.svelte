<script lang="ts">
  import { t } from "$lib/i18n";
  import { doc } from "$lib/stores/document.svelte";
  import { TEXT_LANGUAGES } from "$lib/project/meta";

  const usable = $derived(doc.project !== null || doc.demo);
  // "Pas de chapitre" can be turned on when the project has a single chapter (it becomes the implicit one);
  // it can always be turned off.
  const noChaptersUsable = $derived(usable && (doc.noChapters || doc.canHaveNoChapters));
  const chaptersCount = $derived(doc.chapters.length);
</script>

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
      <span id="opt-note-counter" class="option-label">{t("Footnote count per scene")}</span>
      <span class="option-hint">{t("Shows, in the navigation, how many footnotes each scene holds.")}</span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.noteCounter}
      aria-labelledby="opt-note-counter"
      title={usable ? (doc.noteCounter ? t("Hide the footnote counts") : t("Show the footnote counts")) : t("Open a project to set its options")}
      disabled={!usable}
      onclick={() => doc.setNoteCounter(!doc.noteCounter)}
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
      <span id="opt-chapter-counter" class="option-label">{t("Character count per chapter")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("Not applicable: the project has no chapters.")}
        {:else}
          {t("Shows, discreetly beside the title of each chapter, its number of characters (incl. spaces).")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.chapterCounter}
      aria-labelledby="opt-chapter-counter"
      title={usable ? (doc.chapterCounter ? t("Hide the chapters' character counts") : t("Show the chapters' character counts")) : t("Open a project to set its options")}
      disabled={!usable || doc.noChapters}
      onclick={() => doc.setChapterCounter(!doc.chapterCounter)}
    >
      <span class="knob"></span>
    </button>
  </div>

</div>

<style>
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
  .switch {
    flex: none;
    position: relative;
    width: 38px;
    height: 22px;
    border-radius: 11px;
    border: 1px solid var(--border);
    background: var(--surface);
    transition: background 0.12s, border-color 0.12s;
  }
  .switch[aria-checked="true"] {
    background: var(--accent);
    border-color: var(--accent);
  }
  .switch:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--muted);
    transition: transform 0.12s, background 0.12s;
  }
  .switch[aria-checked="true"] .knob {
    transform: translateX(16px);
    background: var(--on-accent);
  }
</style>
