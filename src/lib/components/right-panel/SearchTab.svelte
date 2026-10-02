<script lang="ts">
  import Icon from "$lib/components/Icon.svelte";

  // Phase 1: static placeholders (no real search index yet — see PLAN-DEV.md,
  // phase 5). Previous/next/validate/reject all move the same counter.
  const TOTAL_MATCHES = 12;
  let matchIndex = $state(2);
  let query = $state("mer");
  let replacement = $state("");
  let toggles = $state({ case: false, word: false, regex: false, accents: true });
  let showReplaceWarn = $state(false);

  function moveMatch(delta: number) {
    matchIndex = ((matchIndex - 1 + delta + TOTAL_MATCHES) % TOTAL_MATCHES) + 1;
  }
</script>

<div class="panel-section">
  <div class="panel-section-label">Paramètres</div>
  <div class="field">
    <label for="q">Rechercher</label>
    <input id="q" type="text" bind:value={query} />
  </div>
  <div class="field">
    <label for="r">Remplacer par</label>
    <input id="r" type="text" placeholder="Texte de remplacement" bind:value={replacement} />
  </div>
  <div class="toggles" role="group" aria-label="Options de recherche">
    <button class="toggle" aria-pressed={toggles.case} title="Respecter la casse" onclick={() => (toggles.case = !toggles.case)}>Aa</button>
    <button class="toggle" aria-pressed={toggles.word} title="Mot entier" onclick={() => (toggles.word = !toggles.word)}>ab</button>
    <button class="toggle" aria-pressed={toggles.regex} title="Expression régulière" onclick={() => (toggles.regex = !toggles.regex)}>.*</button>
    <button class="toggle" aria-pressed={toggles.accents} title="Ignorer les accents" onclick={() => (toggles.accents = !toggles.accents)}>é</button>
  </div>
</div>

<div class="panel-section">
  <div class="panel-section-label">Résultats</div>
  <div class="nav-count">
    <button class="round-btn sm" title="Occurrence précédente" aria-label="Occurrence précédente" onclick={() => moveMatch(-1)}>
      <Icon name="left" size={16} />
    </button>
    <div class="count"><b>{matchIndex}</b> sur <b>{TOTAL_MATCHES}</b> <mark class="hit">occurrences</mark> · 4 chapitres</div>
    <button class="round-btn sm" title="Occurrence suivante" aria-label="Occurrence suivante" onclick={() => moveMatch(1)}>
      <Icon name="right" size={16} />
    </button>
  </div>
  <div class="round-actions">
    <button class="round-btn accept" title="Valider (remplace et passe à la suivante)" aria-label="Valider" onclick={() => moveMatch(1)}>
      <Icon name="check" size={16} />
    </button>
    <button class="round-btn reject" title="Refuser (passe à la suivante sans remplacer)" aria-label="Refuser" onclick={() => moveMatch(1)}>
      <Icon name="x" size={16} />
    </button>
  </div>
</div>

<div class="panel-section">
  <div class="center-actions"><button class="btn" onclick={() => (showReplaceWarn = true)}>Tout remplacer</button></div>
  {#if showReplaceWarn}
    <div class="warn">
      <Icon name="warn" size={16} />
      <div>
        <b>12 remplacements dans 4 chapitres.</b><br />Vous pourrez annuler le dernier remplacement global.
        <div class="row-actions" style="margin-top:8px">
          <button class="btn primary">Confirmer</button>
          <button class="btn" onclick={() => (showReplaceWarn = false)}>Annuler</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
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
