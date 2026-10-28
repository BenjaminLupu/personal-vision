<script lang="ts">
  // The French dictionary, offline (the data is in the program): the forms of a word and the lemma they come from, how common it is, the tables of
  // conjugation or of gender and number, the synonyms, and the words near it when it is not there. A word of the results leads to its own page.
  import { tick } from "svelte";
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import { dictionary } from "$lib/stores/dictionary.svelte";
  import { commonness, conjugation, declension, describe, kindsOf, variantNote, type Card } from "$lib/dictionary/model";

  let queryEl: HTMLInputElement | undefined = $state();

  // The tab comes out on a word of the text: the field is selected, ready for another word.
  $effect(() => {
    if (!dictionary.focusRequest) return;
    void tick().then(() => queryEl?.select());
  });

  const lookUp = (word: string) => void dictionary.search(word);
  const detail = (card: Card) => ({ kinds: kindsOf(card.forms), common: commonness(card.hits.length ? card.hits : card.forms), conj: conjugation(card.forms, card.lemma), decl: declension(card.forms) });
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("French dictionary")}</div>
  <form
    class="search"
    onsubmit={(e) => {
      e.preventDefault();
      lookUp(dictionary.query);
    }}
  >
    <input type="text" spellcheck="false" autocomplete="off" aria-label={t("Word to look up")} placeholder={t("A word")} bind:this={queryEl} bind:value={dictionary.query} />
    <button class="go" type="submit" title={t("Look up")} aria-label={t("Look up")}><Icon name="search" size={15} /></button>
  </form>
  {#if dictionary.loading}
    <div class="note">{t("Looking up…")}</div>
  {:else if dictionary.error}
    <div class="note error">{dictionary.error}</div>
  {:else if !dictionary.result}
    <div class="note">{t("The dictionary is in the program: it works with no network. Right-click a word of the text, then “Look up in the dictionary”.")}</div>
  {/if}
</div>

{#if dictionary.result && !dictionary.loading}
  {@const found = dictionary.result}
  {#if !found.cards.length}
    <div class="panel-section">
      <div class="note">{t("“{word}” is not in the dictionary.", { word: found.query })}</div>
      {#if found.suggestions.length}
        <div class="panel-section-label">{t("Did you mean")}</div>
        <div class="chips">
          {#each found.suggestions as word (word)}<button class="chip" onclick={() => lookUp(word)}>{word}</button>{/each}
        </div>
      {/if}
    </div>
  {/if}
  {#each found.cards as card (card.lemma)}
    {@const d = detail(card)}
    <div class="panel-section card">
      <div class="lemma">{card.lemma}</div>
      <div class="kinds">{d.kinds.join(", ")}{#if d.kinds.length} · {/if}{d.common}</div>
      {#if card.hits.length}
        <ul class="hits">
          {#each card.hits as hit}
            <li><b>{hit.form}</b> — {describe(hit.tags)}{#if variantNote(hit.variant)} <span class="variant">({variantNote(hit.variant)})</span>{/if}</li>
          {/each}
        </ul>
      {/if}
      {#if card.synonyms.length}
        <div class="sub">{t("Synonyms")}</div>
        {#each card.synonyms as group}
          <div class="group">
            {#if group.category}<span class="category">{group.category}</span>{/if}
            <div class="chips">
              {#each group.words as word (word)}<button class="chip" onclick={() => lookUp(word)}>{word}</button>{/each}
            </div>
          </div>
        {/each}
      {/if}
      {#if d.conj}
        <details class="table">
          <summary>{t("Conjugation")}</summary>
          <div class="nominal">
            {#if d.conj.infinitive.length}<div><span class="category">{t("Infinitive")}</span> {d.conj.infinitive.join(" / ")}</div>{/if}
            {#if d.conj.presentParticiple.length}<div><span class="category">{t("Present participle")}</span> {d.conj.presentParticiple.join(" / ")}</div>{/if}
            {#if d.conj.pastParticiple.length}
              <div>
                <span class="category">{t("Past participle")}</span>
                {d.conj.pastParticiple.map((p) => `${p.forms.join(" / ")} (${p.label})`).join(" · ")}
              </div>
            {/if}
          </div>
          {#each d.conj.moods as mood}
            <div class="mood">{mood.mood}</div>
            <div class="tenses">
              {#each mood.tenses as tense}
                <div class="tense">
                  <div class="category">{tense.label}</div>
                  {#each tense.rows as row}<div class="row">{row.text}</div>{/each}
                </div>
              {/each}
            </div>
          {/each}
        </details>
      {/if}
      {#if d.decl.length}
        <details class="table" open={!d.conj}>
          <summary>{t("Forms")}</summary>
          {#each d.decl as g}
            <div class="row"><span class="category">{g.label}</span> {g.forms.join(", ")}</div>
          {/each}
        </details>
      {/if}
    </div>
  {/each}
{/if}

{#if dictionary.history.length}
  <div class="panel-section">
    <div class="panel-section-label">{t("Looked up")}</div>
    <div class="chips">
      {#each dictionary.history as word (word)}<button class="chip" onclick={() => lookUp(word)}>{word}</button>{/each}
    </div>
    <div class="center-actions start-over"><button class="btn" onclick={() => dictionary.clearHistory()}>{t("Clear")}</button></div>
  </div>
{/if}

<div class="panel-section credits">
  {t("French data: Dicollecte (Grammalecte), licence MPL 2.0. Synonyms: thesaurus by Frédéric Labbé, licence LGPL 2.1 or later.")}
</div>

<style>
  .search {
    display: flex;
    gap: 6px;
  }
  .search input {
    flex: 1;
    min-width: 0;
  }
  .go {
    flex: none;
    width: 30px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--muted);
    display: grid;
    place-items: center;
  }
  .go:hover {
    color: var(--accent);
    border-color: var(--accent);
  }
  .note {
    margin-top: 8px;
    font-size: 12px;
    color: var(--muted);
  }
  .note.error {
    color: var(--danger, #b3261e);
  }
  .lemma {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.2;
  }
  .kinds {
    color: var(--muted);
    font-size: 12px;
    margin-bottom: 6px;
  }
  .hits {
    margin: 6px 0;
    padding-left: 16px;
  }
  .variant {
    color: var(--muted);
    font-size: 12px;
  }
  .sub {
    margin-top: 10px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .category {
    color: var(--muted);
    font-size: 12px;
    margin-right: 6px;
  }
  .group {
    margin-top: 4px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
  }
  .chip {
    padding: 1px 8px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text);
    font-size: 13px;
  }
  .chip:hover {
    color: var(--accent);
    border-color: var(--accent);
  }
  .table {
    margin-top: 10px;
  }
  .table summary {
    cursor: pointer;
    font-weight: 600;
  }
  .nominal {
    margin: 6px 0;
  }
  .mood {
    margin-top: 8px;
    font-weight: 600;
  }
  .tenses {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
  }
  .tense {
    min-width: 130px;
  }
  .start-over {
    margin-top: 10px;
  }
  .credits {
    font-size: 11px;
    color: var(--faint);
  }
</style>
