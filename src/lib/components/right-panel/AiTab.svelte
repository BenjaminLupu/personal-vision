<script lang="ts">
  import Icon from "$lib/components/Icon.svelte";

  // Phase 1: static thread, no real Anthropic API call yet (see PLAN-DEV.md,
  // phase 5 — key in the OS keychain, Rust-side calls, streaming, memory file).
  type Scope = "Sélection" | "Scène" | "Chapitre" | "Roman";
  let scope = $state<Scope>("Scène");
  const selectionPreview = "Le vent tourna avant…";

  let confirmAnswered = $state<null | boolean>(null);

  function pickScope(s: Scope) {
    scope = s;
  }
</script>

<div class="ai-header">
  <div class="ai-scope-row">
    <Icon name="target" size={15} />
    <div class="segmented" role="group" aria-label="Portée">
      <button class="sel" class:active={scope === "Sélection"} title="Sélection" onclick={() => pickScope("Sélection")}>
        {selectionPreview}
      </button>
      <button class:active={scope === "Scène"} onclick={() => pickScope("Scène")}>Scène</button>
      <button class:active={scope === "Chapitre"} onclick={() => pickScope("Chapitre")}>Chapitre</button>
      <button class:active={scope === "Roman"} onclick={() => pickScope("Roman")}>Roman</button>
    </div>
  </div>
  {#if scope === "Roman"}
    <div class="warn">
      <Icon name="warn" size={16} />
      <div><b>Portée « roman » : ≈ 62 000 tokens</b><br />Tout le texte sera envoyé à l’IA. Confirmez pour continuer.</div>
    </div>
  {/if}
</div>

<div class="ai-thread">
  <div class="ai-msg user"><p>Rends ce paragraphe plus sombre.</p></div>
  <div class="ai-msg assistant">
    <p>
      Voici une proposition : « Elle ne trouva le sommeil qu’aux premières lueurs, hantée par ce ciel d’encre. » Veux-tu que je l’applique
      dans le texte ?
    </p>
    {#if confirmAnswered === null}
      <div class="ai-confirm">
        <button class="round-btn accept sm" title="Oui, appliquer" aria-label="Oui, appliquer" onclick={() => (confirmAnswered = true)}>
          <Icon name="check" size={16} />
        </button>
        <button class="round-btn reject sm" title="Non" aria-label="Non" onclick={() => (confirmAnswered = false)}>
          <Icon name="x" size={16} />
        </button>
      </div>
    {:else}
      <div class="ai-confirm">
        <span class="ai-confirm-result">{confirmAnswered ? "Modification appliquée." : "Non appliquée."}</span>
      </div>
    {/if}
    <div class="ai-tokens">Envoyés 980 · Reçus 210 tokens</div>
  </div>
</div>

<div class="ai-composer">
  <div class="ai-input-row">
    <textarea
      rows="3"
      placeholder="Demandez une suggestion ou une modification…"
      onkeydown={(e) => {
        if (e.key === "Enter" && !e.shiftKey) e.preventDefault();
      }}
    ></textarea>
    <button class="ai-send" title="Envoyer" aria-label="Envoyer"><Icon name="arrow-up" size={15} /></button>
  </div>
</div>
<div class="ai-pill-row">
  <button class="ai-pill">Sonnet 5<Icon name="down" size={11} /></button>
  <button class="ai-pill">Effort : Élevé<Icon name="down" size={11} /></button>
</div>

<style>
  .ai-header {
    flex: none;
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .ai-scope-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .segmented {
    display: flex;
    flex: 1;
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 2px;
    gap: 2px;
  }
  .segmented button {
    padding: 3px 10px;
    border-radius: 16px;
    color: var(--muted);
    font-size: 12px;
    white-space: nowrap;
    flex: none;
  }
  .segmented button:hover {
    color: var(--text);
  }
  .segmented button.active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }
  .segmented button.sel {
    flex: 1 1 auto;
    min-width: 28px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ai-thread {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 14px 12px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .ai-msg p {
    margin: 0 0 6px;
    line-height: 1.5;
  }
  .ai-msg p:last-child {
    margin-bottom: 0;
  }
  .ai-msg.user {
    align-self: flex-end;
    max-width: 85%;
    background: var(--accent-soft);
    border-radius: 14px;
    padding: 8px 12px;
  }
  .ai-msg.assistant {
    align-self: stretch;
    color: var(--text);
  }
  .ai-tokens {
    font-size: 11px;
    color: var(--muted);
    margin-top: 8px;
  }
  .ai-confirm {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin-top: 8px;
  }
  .ai-confirm .ai-confirm-result {
    font-size: 12px;
    color: var(--muted);
    font-style: italic;
  }

  .ai-composer {
    flex: none;
    margin: 10px 12px 4px;
    border: 1px solid var(--border);
    border-radius: 16px;
    background: var(--surface);
    box-shadow: var(--shadow);
    padding: 8px;
  }
  .ai-input-row {
    display: flex;
    align-items: flex-end;
    gap: 6px;
  }
  .ai-input-row textarea {
    flex: 1;
    border: 0;
    background: none;
    padding: 4px 6px;
    resize: none;
    min-height: 64px;
    max-height: 200px;
  }
  .ai-input-row textarea:focus-visible {
    outline: none;
  }
  .ai-send {
    flex: none;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    border: 1px solid var(--accent);
    background: var(--surface);
    color: var(--accent);
  }
  .ai-send:hover {
    background: var(--accent);
    color: var(--on-accent);
  }

  .ai-pill-row {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    margin: 0 12px 10px;
  }
  .ai-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border-radius: 20px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    font-size: 12px;
  }
  .ai-pill:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
</style>
