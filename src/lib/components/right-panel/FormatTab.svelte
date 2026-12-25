<script lang="ts">
  import { t } from "$lib/i18n";
    import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { runStructure, showNew } from "$lib/project/structure";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import NbspGlyph from "$lib/components/NbspGlyph.svelte";
  import { settings } from "$lib/stores/settings.svelte";
  import { curlEverywhere, curlHere, fixEverywhere, fixHere, putSpace } from "$lib/typography/apply";
  import { isEpigraph, isRaw } from "$lib/project/scenes";

  // Astérisme (GUIDE.md, B6): the scene at the cursor is cut in two there, with an asterism between.
  async function asterism() {
    activeEditor.flushAll();
    const cut = activeEditor.splitAtCursor();
    if (!cut) {
      toast.show(t("Put the cursor in the text first."));
      return;
    }
    const res = await runStructure({ kind: "insert-asterism", id: cut.sceneId, before: cut.before, after: cut.after });
    await showNew(res?.focusId);
  }

  // A raw text (B27) is cut at the cursor: what is after becomes a scene, or a chapter that takes the rest of the chapter with it.
  async function startHere(into: "scene" | "chapter") {
    activeEditor.flushAll();
    const cut = activeEditor.splitAtCursor();
    if (!cut) {
      toast.show(t("Put the cursor in the text first."));
      return;
    }
    if (!isRaw(doc.findScene(cut.sceneId) ?? {})) {
      toast.show(t("Put the cursor in a raw text."));
      return;
    }
    const res = await runStructure({ kind: "split-raw", id: cut.sceneId, before: cut.before, after: cut.after, into });
    await showNew(res?.focusId);
  }

  // An unnumbered chapter (B58): a new one after the chapter at the cursor (a prologue before the first chapter, or any other place: the menu of the
  // navigation has "before" too), with the default title, ready to be written in.
  async function addUnnumbered() {
    activeEditor.flushAll();
    const here = activeEditor.splitAtCursor();
    const chapter = here && doc.chapterOf(here.sceneId);
    if (!chapter) {
      toast.show(t("Put the cursor in the text first."));
      return;
    }
    const res = await runStructure({ kind: "insert-unnumbered", target: chapter.id, where: "after" });
    await showNew(res?.focusId);
  }

  // A part (B62): it comes before the chapter at the cursor, which it opens (a part precedes its chapters); its title is where the cursor goes.
  async function addPart() {
    activeEditor.flushAll();
    const here = activeEditor.splitAtCursor();
    const chapter = here && doc.chapterOf(here.sceneId);
    if (!chapter) {
      toast.show(t("Put the cursor in the text first."));
      return;
    }
    const res = await runStructure({ kind: "insert-part", target: chapter.id, where: "before" });
    await showNew(res?.focusId);
  }

  // A text without scenes (B61): a new one after the chapter at the cursor, with the default title, ready to be written in.
  async function addSceneless() {
    activeEditor.flushAll();
    const here = activeEditor.splitAtCursor();
    const chapter = here && doc.chapterOf(here.sceneId);
    if (!chapter) {
      toast.show(t("Put the cursor in the text first."));
      return;
    }
    const res = await runStructure({ kind: "insert-sceneless", target: chapter.id, where: "after" });
    await showNew(res?.focusId);
  }

  // An epigraph (B57): a new, empty one at the head of the chapter at the cursor, ready to be written in; when the chapter has one already, the cursor goes to it.
  async function addEpigraph() {
    activeEditor.flushAll();
    const here = activeEditor.splitAtCursor();
    if (!here) {
      toast.show(t("Put the cursor in the text first."));
      return;
    }
    const chapter = doc.chapterOf(here.sceneId);
    if (!chapter || chapter.raw) {
      toast.show(t("An epigraph needs a chapter."));
      return;
    }
    const first = chapter.scenes[0];
    if (first && isEpigraph(first)) {
      await showNew(first.id);
      return;
    }
    const res = await runStructure({ kind: "insert-epigraph", target: chapter.id });
    await showNew(res?.focusId);
  }

  // A new, empty raw text after the scene at the cursor (or after the raw text outside any chapter), ready to be written in.
  async function addRawText() {
    activeEditor.flushAll();
    const here = activeEditor.splitAtCursor();
    if (!here) {
      toast.show(t("Put the cursor in the text first."));
      return;
    }
    const chapter = doc.chapterOf(here.sceneId);
    const res = await runStructure(chapter?.raw ? { kind: "insert-raw-chapter", target: chapter.id, where: "after" } : { kind: "insert-raw", target: here.sceneId, where: "after" });
    await showNew(res?.focusId);
  }

  // Buttons must not take the focus away from the text they act on.
  const keepFocus = (e: MouseEvent) => e.preventDefault();

  // The palette of the accented letters (BACKLOG.md, B56): the capitals that a keyboard hardly gives, and the ligature in both cases. A click writes one.
  const NBSP = "\u00a0";
  const LETTERS = ["À", "Â", "Ä", "É", "È", "Ê", "Ë", "Î", "Ï", "Ô", "Ö", "Ù", "Û", "Ü", "Ÿ", "Ç", "œ", "Œ"].map((c) => ({ label: c, text: c, atStart: c, title: c }));
  // the dashes and the guillemets (with their no-break space, as typed with "*"; the em dash takes its space at the start of a paragraph only)
  const marks = $derived([
    { label: "—", text: "—", atStart: "—" + NBSP, title: t("Em dash") },
    { label: "–", text: "–", atStart: "–", title: t("En dash") },
    { label: "«", text: "«" + NBSP, atStart: "«" + NBSP, title: t("Opening guillemet (and a space)") },
    { label: "»", text: NBSP + "»", atStart: NBSP + "»", title: t("Closing guillemet (and a space)") },
    { label: "…", text: "…", atStart: "…", title: t("Ellipsis") },
    { label: "\u2019", text: "\u2019", atStart: "\u2019", title: t("Typographic apostrophe") }
  ]);
  const format = (kind: "strong" | "em" | "sup" | "scream") => {
    if (!activeEditor.toggle(kind)) toast.show(t("Put the cursor in the text first."));
  };
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Structure")}</div>
  <div class="format-buttons wrap">
    <button
      class="format-btn"
      title={t("Asterism")}
      aria-label={t("Asterism")}
      disabled={exchange.locked || activeEditor.inNote}
      onmousedown={keepFocus}
      onclick={() => void asterism()}>*</button
    >
    <button
      class="format-btn"
      title={t("Footnote")}
      aria-label={t("Footnote")}
      disabled={exchange.locked || activeEditor.inNote}
      onmousedown={keepFocus}
      onclick={() => {
        if (!activeEditor.insertNote()) toast.show(t("Put the cursor in the text first."));
      }}>¹</button
    >
    <button
      class="format-btn"
      title={t("Bulleted list")}
      aria-label={t("Bulleted list")}
      aria-pressed={activeEditor.list}
      disabled={exchange.locked || activeEditor.inNote}
      onmousedown={keepFocus}
      onclick={() => {
        if (!activeEditor.toggleList()) toast.show(t("Put the cursor in the text first."));
      }}><Icon name="list" size={17} /></button
    >
    <button
      class="format-btn"
      title={t("Start a scene here")}
      aria-label={t("Start a scene here")}
      disabled={exchange.locked || activeEditor.inNote}
      onmousedown={keepFocus}
      onclick={() => void startHere("scene")}>{t("Sc")}</button
    >
    <button
      class="format-btn"
      title={t("Start a chapter here")}
      aria-label={t("Start a chapter here")}
      disabled={exchange.locked || activeEditor.inNote}
      onmousedown={keepFocus}
      onclick={() => void startHere("chapter")}><span>{t("Ch")}<span class="num">1</span></span></button
    >
    <button
      class="format-btn"
      title={t("Unnumbered chapter")}
      aria-label={t("Unnumbered chapter")}
      disabled={exchange.locked || activeEditor.inNote || doc.hideChapters}
      onmousedown={keepFocus}
      onclick={() => void addUnnumbered()}>{t("Ch")}</button
    >
    <button
      class="format-btn"
      title={t("Part")}
      aria-label={t("Part")}
      disabled={exchange.locked || activeEditor.inNote || doc.hideChapters}
      onmousedown={keepFocus}
      onclick={() => void addPart()}>{t("Pt")}</button
    >
    <button
      class="format-btn"
      title={t("Text without scenes")}
      aria-label={t("Text without scenes")}
      disabled={exchange.locked || activeEditor.inNote || doc.hideChapters}
      onmousedown={keepFocus}
      onclick={() => void addSceneless()}>{t("Tx")}</button
    >
    <button
      class="format-btn"
      title={t("Epigraph")}
      aria-label={t("Epigraph")}
      disabled={exchange.locked || activeEditor.inNote}
      onmousedown={keepFocus}
      onclick={() => void addEpigraph()}><Icon name="quote" size={17} /></button
    >
    <button
      class="format-btn"
      title={t("Add a raw text")}
      aria-label={t("Add a raw text")}
      disabled={exchange.locked || activeEditor.inNote}
      onmousedown={keepFocus}
      onclick={() => void addRawText()}><Icon name="raw" size={17} /></button
    >
  </div>
</div>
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
      onclick={() => format("strong")}>{t("B")}</button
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
    <button
      class="format-btn"
      title={t("Superscript")}
      aria-pressed={activeEditor.sup}
      aria-label={t("Superscript")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => format("sup")}><Icon name="superscript" size={17} /></button
    >
    <button
      class="format-btn"
      title={t("Scream")}
      aria-pressed={activeEditor.scream}
      aria-label={t("Scream")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => format("scream")}><Icon name="megaphone" size={17} /></button
    >
    <button
      class="format-btn"
      title={t("Lower the voice")}
      aria-pressed={activeEditor.lowered > 0}
      aria-label={t("Lower the voice")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={(e) => {
        if (!activeEditor.lower(e.shiftKey ? -1 : 1)) toast.show(t("Put the cursor in the text first."));
      }}><Icon name="voice-low" size={17} /></button
    >
  </div>
</div>
<div class="panel-section">
  <div class="panel-section-label">{t("Special characters")}</div>
  <div class="format-buttons wrap">
    {#each [...LETTERS, ...marks] as mark (mark.label)}
      <button
        class="format-btn"
        title={mark.title}
        aria-label={mark.title}
        disabled={exchange.locked}
        onmousedown={keepFocus}
        onclick={() => {
          if (!activeEditor.insertText(mark.text, mark.atStart)) toast.show(t("Put the cursor in the text first."));
        }}>{mark.label}</button
      >
    {/each}
  </div>
  <div class="lock-note">{t("From the keyboard: é* gives É, oe* gives Œ, -* gives –, --* gives —, \"* gives «, *\" gives », ... gives ….")}</div>
</div>
<div class="panel-section">
  <div class="panel-section-label">{t("Apostrophes")}</div>
  <div class="lock-note">{t("The apostrophe of the keyboard (') becomes the typographic one (’) as you type it after a letter or a digit.")}</div>
  <div class="format-buttons wrap tool">
    <button class="btn" disabled={exchange.locked} onmousedown={keepFocus} onclick={() => curlHere()} title={t("Rewrites the apostrophes of the keyboard as typographic ones, in the selection or, with none, in the scene or the note that has the cursor")}>{t("Fix the selection or the scene")}</button>
    <button class="btn" disabled={exchange.locked} onclick={() => void curlEverywhere()} title={t("Rewrites the apostrophes of the keyboard as typographic ones, in the whole novel (after a question; it can be undone from the Search tab)")}>{t("Fix the whole novel…")}</button>
  </div>
</div>
<div class="panel-section">
  <div class="panel-section-label">{t("Non-breaking spaces")}</div>
  <div class="format-buttons wrap">
    <button
      class="format-btn"
      title={t("Thin non-breaking space (Ctrl+Alt+Shift+Space)")}
      aria-label={t("Thin non-breaking space (Ctrl+Alt+Shift+Space)")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => {
        if (!putSpace("thin")) toast.show(t("Put the cursor in the text first."));
      }}><NbspGlyph thin /></button
    >
    <button
      class="format-btn"
      title={t("Non-breaking space (Ctrl+Shift+Space)")}
      aria-label={t("Non-breaking space (Ctrl+Shift+Space)")}
      disabled={exchange.locked}
      onmousedown={keepFocus}
      onclick={() => {
        if (!putSpace("plain")) toast.show(t("Put the cursor in the text first."));
      }}><NbspGlyph /></button
    >
  </div>
  <div class="switch-row">
    <span id="opt-show-nbsp" class="switch-label">{t("Show them in the text")}</span>
    <button
      class="switch"
      role="switch"
      aria-checked={settings.showNbsp}
      aria-labelledby="opt-show-nbsp"
      title={settings.showNbsp ? t("Hide the no-break spaces") : t("Show the no-break spaces")}
      onclick={() => settings.setShowNbsp(!settings.showNbsp)}
    >
      <span class="knob"></span>
    </button>
  </div>
  <div class="lock-note">{t("A small dot marks each one: filled for the thin one, a ring for the ordinary one.")}</div>
  <div class="format-buttons wrap tool">
    <button class="btn" disabled={exchange.locked} onmousedown={keepFocus} onclick={() => fixHere()} title={t("Puts the no-break spaces where French typography wants them, in the selection or, with none, in the scene or the note that has the cursor")}>{t("Fix the selection or the scene")}</button>
    <button class="btn" disabled={exchange.locked} onclick={() => void fixEverywhere()} title={t("Puts the no-break spaces where French typography wants them, in the whole novel (after a question; it can be undone from the Search tab)")}>{t("Fix the whole novel…")}</button>
  </div>
  <div class="lock-note">{t("Before ; ! ? : % € $ £, inside « », after a dash of dialogue or M. Mme Dr p. n°, in numbers (1 000), before an ellipsis.")}</div>
</div>

<style>
  .format-buttons {
    display: flex;
    gap: 6px;
  }
  /* the number after "Ch": this chapter is numbered (the unnumbered one has none) */
  .num {
    font-size: 0.7em;
    vertical-align: sub;
    margin-left: 1px;
  }
  .wrap {
    flex-wrap: wrap;
  }
  .format-btn {
    width: 36px;
    height: 32px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 15px;
    display: inline-grid;
    place-items: center;
  }
  .format-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .format-btn:disabled {
    opacity: 0.4;
    pointer-events: none;
  }
  .switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: 10px 0 4px;
  }
  .switch-label {
    color: var(--text);
  }
  .tool {
    margin-top: 12px;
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
