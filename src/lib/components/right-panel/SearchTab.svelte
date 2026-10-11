<script lang="ts">
  import { t, tn } from "$lib/i18n";
  import { tick } from "svelte";
  import Icon from "$lib/components/Icon.svelte";
  import ActionIcon from "$lib/components/ActionIcon.svelte";
  import { search } from "$lib/stores/search.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { reveal } from "$lib/search/reveal";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { replaceAll, replaceCurrent, undoGlobal } from "$lib/search/apply";

  let queryEl: HTMLInputElement | undefined = $state();

  const chapterCount = $derived(search.perChapter.size);
  const total = $derived(search.hits.length);
  // the occurrences in footnotes are told apart from those in the text (B11)
  const inNotes = $derived(search.hits.filter((h) => h.note).length);
  const currentNote = $derived(search.current?.note ? notesPane.numberOf({ sceneId: search.current.sceneId, label: search.current.note }) : 0);
  /** Valider, Refuser and Tout remplacer wait for a replacement text: an empty field is "not replacing yet". */
  const canReplace = $derived(total > 0 && search.replacement !== "" && !exchange.locked);
  /** With a single occurrence there is nothing to skip to and nothing more to replace than Valider does. */
  const canSeveral = $derived(canReplace && total > 1);

  // The search runs as the query or an option changes; the page then goes to the
  // first occurrence from where the cursor is (after a short pause, so typing is not
  // interrupted by the page moving).
  let pause: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    void search.query;
    void JSON.stringify(search.options);
    clearTimeout(pause);
    if (!search.query) return;
    pause = setTimeout(() => {
      search.select(search.nearest());
      void reveal(search.current);
    }, 250);
    return () => clearTimeout(pause);
  });

  // Ctrl+F: the field takes the focus, with its text selected.
  $effect(() => {
    if (!search.focusRequest) return;
    void tick().then(() => {
      queryEl?.focus();
      queryEl?.select();
    });
  });

  /** Effacer: both fields are emptied (the highlights go with the query) and the cursor is in the search field. */
  function startOver() {
    search.query = "";
    search.replacement = "";
    queryEl?.focus();
  }

  function move(delta: 1 | -1) {
    search.step(delta);
    void reveal(search.current);
  }

</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Search settings")}</div>
  <div class="field">
    <label for="q">{t("Find")}</label>
    <input
      id="q"
      type="text"
      spellcheck="false"
      autocomplete="off"
      bind:this={queryEl}
      bind:value={search.query}
      onkeydown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (total > 1) move(e.shiftKey ? -1 : 1);
          else if (total === 1) void reveal(search.current); // the only occurrence: show it again
        }
      }}
    />
  </div>
  {#if exchange.locked}<div class="lock-note">{t("Searching stays possible; replacing waits until Claude has finished.")}</div>{/if}
  <div class="field">
    <label for="r">{t("Replace with")}</label>
    <input id="r" type="text" spellcheck="false"
      autocomplete="off" placeholder={t("Replacement text")} disabled={exchange.locked} bind:value={search.replacement} />
  </div>
  <div class="toggles" role="group" aria-label={t("Search options")}>
    <button class="toggle" aria-pressed={search.options.caseSensitive} title={t("Match case")} onclick={() => (search.options.caseSensitive = !search.options.caseSensitive)}>Aa</button>
    <button class="toggle" aria-pressed={search.options.wholeWord} title={t("Whole word")} onclick={() => (search.options.wholeWord = !search.options.wholeWord)}>ab</button>
    <button class="toggle" aria-pressed={search.options.ignoreAccents} title={t("Ignore accents")} onclick={() => (search.options.ignoreAccents = !search.options.ignoreAccents)}>é</button>
  </div>
  <div class="center-actions start-over"><button class="btn" onclick={startOver}>{t("Clear")}</button></div>
</div>

<div class="panel-section">
  <div class="panel-section-label">{t("Results")}</div>
  <div class="nav-count">
    <button class="nav-arrow" title={t("Previous match")} aria-label={t("Previous match")} disabled={total < 2} onclick={() => move(-1)}>
      <Icon name="left" size={15} />
    </button>
    <div class="count" aria-live="polite">
      {#if !search.query}
        {t("Type the text to look for")}
      {:else if !total}
        {t("No")} <mark class="hit">{t("match")}</mark>
      {:else}
        <b>{search.index + 1}</b> {t("of")} <b>{total}</b> <mark class="hit">{tn(total, "match", "matches")}</mark>{#if !doc.hideChapters} · {tn(chapterCount, "{n} chapter", "{n} chapters")}{/if}
      {/if}
    </div>
    <button class="nav-arrow" title={t("Next match")} aria-label={t("Next match")} disabled={total < 2} onclick={() => move(1)}>
      <Icon name="right" size={15} />
    </button>
  </div>
  {#if inNotes}
    <!-- the occurrences in footnotes are told apart from those in the text -->
    <div class="notes-line">{t("{n} in the footnotes", { n: inNotes })}{#if currentNote} · <b>{t("in note {n}", { n: currentNote })}</b>{/if}</div>
  {/if}
  <div class="round-actions">
    <button class="round-btn accept" title={t("Accept (replaces and moves to the next)")} aria-label={t("Accept")} disabled={!canReplace} onclick={() => void replaceCurrent()}>
      <ActionIcon name="check" />
    </button>
    <button class="round-btn reject" title={t("Refuse (moves to the next without replacing)")} aria-label={t("Refuse")} disabled={!canSeveral} onclick={() => move(1)}>
      <ActionIcon name="x" />
    </button>
  </div>
</div>

<div class="panel-section">
  <div class="center-actions"><button class="btn" disabled={!canSeveral} onclick={() => void replaceAll()}>{t("Replace all")}</button></div>
  {#if search.hasGlobalUndo}
    <div class="center-actions"><button class="btn" onclick={undoGlobal}>{t("Undo the last global replacement")}</button></div>
  {/if}
</div>

<style>
  .lock-note {
    font-size: 12px;
    color: var(--muted);
    font-style: italic;
  }
  .start-over {
    margin-top: 10px;
  }
  .toggles {
    display: flex;
    gap: 4px;
  }
  .toggle {
    min-width: 30px;
    height: 26px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    font-weight: 600;
  }
  .toggle:hover {
    color: var(--accent);
    border-color: var(--accent);
  }
  .toggle[aria-pressed="true"] {
    background: var(--accent-soft);
    color: var(--accent);
    border-color: var(--accent);
  }
  .count {
    color: var(--muted);
  }
  .count :global(b) {
    color: var(--text);
  }
  mark.hit {
    background: var(--hit);
    color: inherit;
    border-radius: 2px;
    padding: 0 1px;
  }
  .nav-count {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  .nav-count .count {
    flex: none;
  }
  .notes-line {
    text-align: center;
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 8px;
  }
  .notes-line :global(b) {
    color: var(--text);
  }
  .round-actions {
    display: flex;
    justify-content: center;
    gap: 10px;
  }
  .row-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
</style>
