<script lang="ts">
  import { doc } from "$lib/stores/document.svelte";
</script>

<div class="panel-section">
  <div class="panel-section-label">Chapitres</div>
  <div class="option">
    <div class="option-text">
      <span id="opt-chapter-titles" class="option-label">Titre de chapitre</span>
      <span class="option-hint">
        {#if doc.chapterTitles}
          Chaque chapitre peut avoir un titre, après son numéro.
        {:else}
          Les titres sont cachés : ils restent dans les fichiers, mais ne sont pas exportés.
        {/if}
      </span>
    </div>
    <button
      class="switch"
      role="switch"
      aria-checked={doc.chapterTitles}
      aria-labelledby="opt-chapter-titles"
      title={doc.project || doc.demo ? (doc.chapterTitles ? "Cacher les titres de chapitre" : "Afficher les titres de chapitre") : "Ouvrez un projet pour régler ses options"}
      disabled={!doc.project && !doc.demo}
      onclick={() => doc.setChapterTitles(!doc.chapterTitles)}
    >
      <span class="knob"></span>
    </button>
  </div>
  {#if !doc.project && !doc.demo}
    <p class="no-project">Aucun projet ouvert : ses options apparaîtront ici.</p>
  {/if}
</div>

<style>
  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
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
