<script lang="ts">
  import { t } from "$lib/i18n";
  import { doc } from "$lib/stores/document.svelte";

  const usable = $derived(doc.project !== null || doc.demo);
  // "Pas de chapitre" can be turned on when the project has a single chapter (it becomes the implicit one);
  // it can always be turned off.
  const noChaptersUsable = $derived(usable && (doc.noChapters || doc.canHaveNoChapters));
  const chaptersCount = $derived(doc.chapters.length);
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Chapitres")}</div>

  <div class="option">
    <div class="option-text">
      <span id="opt-no-chapters" class="option-label">{t("Pas de chapitre")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("Le texte est une suite de scènes (une nouvelle) : le niveau chapitre n’est pas affiché.")}
        {:else if usable && !doc.canHaveNoChapters}
          {t("Possible quand le projet n’a qu’un seul chapitre (il en a {n}).", { n: chaptersCount })}
        {:else}
          {t("Pour une nouvelle : le texte est une suite de scènes, sans chapitres.")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.noChapters}
      aria-labelledby="opt-no-chapters"
      title={!usable ? t("Ouvrez un projet pour régler ses options") : doc.noChapters ? t("Afficher les chapitres") : t("Cacher le niveau chapitre")}
      disabled={!noChaptersUsable}
      onclick={() => doc.setNoChapters(!doc.noChapters)}
    >
      <span class="knob"></span>
    </button>
  </div>

  <div class="option">
    <div class="option-text">
      <span id="opt-chapter-titles" class="option-label">{t("Titre de chapitre")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("Sans objet : le projet n’a pas de chapitre.")}
        {:else if doc.chapterTitles}
          {t("Chaque chapitre peut avoir un titre, après son numéro.")}
        {:else}
          {t("Les titres sont cachés : ils restent dans les fichiers, mais ne sont pas exportés.")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.chapterTitles}
      aria-labelledby="opt-chapter-titles"
      title={usable ? (doc.chapterTitles ? t("Cacher les titres de chapitre") : t("Afficher les titres de chapitre")) : t("Ouvrez un projet pour régler ses options")}
      disabled={!usable || doc.noChapters}
      onclick={() => doc.setChapterTitles(!doc.chapterTitles)}
    >
      <span class="knob"></span>
    </button>
  </div>

  <div class="option">
    <div class="option-text">
      <span id="opt-chapter-counter" class="option-label">{t("Compteur de signes par chapitre")}</span>
      <span class="option-hint">
        {#if doc.noChapters}
          {t("Sans objet : le projet n’a pas de chapitre.")}
        {:else}
          {t("Affiche, discrètement à côté du titre de chaque chapitre, son nombre de signes (espaces comprises).")}
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.chapterCounter}
      aria-labelledby="opt-chapter-counter"
      title={usable ? (doc.chapterCounter ? t("Cacher le compteur de signes des chapitres") : t("Afficher le compteur de signes des chapitres")) : t("Ouvrez un projet pour régler ses options")}
      disabled={!usable || doc.noChapters}
      onclick={() => doc.setChapterCounter(!doc.chapterCounter)}
    >
      <span class="knob"></span>
    </button>
  </div>

  {#if !usable}
    <p class="no-project">{t("Aucun projet ouvert : ses options apparaîtront ici.")}</p>
  {/if}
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
  .no-project {
    margin: 12px 0 0;
    color: var(--muted);
    font-size: 12px;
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
