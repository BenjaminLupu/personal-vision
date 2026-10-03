<script lang="ts">
  import { onMount, tick } from "svelte";
  import Icon from "$lib/components/Icon.svelte";
  import { ai } from "$lib/stores/ai.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { contextMenu, type MenuEntry } from "$lib/stores/contextMenu.svelte";
  import { inTauri, confirmAction } from "$lib/project/api";
  import { EFFORT_LABELS, specOf } from "$lib/ai/models";
  import type { Scope } from "$lib/ai/context";

  let keyInput = $state("");
  let input = $state("");
  let threadEl: HTMLDivElement | undefined = $state();

  onMount(() => void ai.refresh());

  const scopes: { id: Scope; label: string }[] = [
    { id: "scene", label: "Scène" },
    { id: "chapter", label: "Chapitre" },
    { id: "novel", label: "Roman" }
  ];

  // "Sélection" shows the first words of the selection itself (GUIDE.md, E), or the word when nothing is selected.
  const selection = $derived(activeEditor.selectedText.replace(/\s+/g, " ").trim());
  const hasProject = $derived(doc.project !== null || doc.demo);

  const canSend = $derived(
    ai.enabled &&
      !ai.sending &&
      input.trim() !== "" &&
      (ai.scope !== "novel" || ai.novelConfirmed) &&
      hasProject &&
      ai.context() !== null
  );
  const whyNot = $derived(
    !hasProject
      ? "Ouvrez un projet pour que l’assistant lise votre texte."
      : ai.scope === "selection" && !selection
        ? "Sélectionnez d’abord du texte dans l’éditeur."
        : ai.scope === "novel" && !ai.novelConfirmed
          ? "Confirmez d’abord l’envoi du roman entier."
          : ai.context() === null
            ? "Rien à envoyer pour cette portée : placez le curseur dans le texte."
            : ""
  );

  // the whole novel: its size is counted by the API, without running anything
  $effect(() => {
    if (ai.enabled && ai.scope === "novel") {
      void ai.model;
      void ai.estimateNovel();
    }
  });

  // the conversation scrolls to its end as the answer comes in
  $effect(() => {
    const last = ai.thread[ai.thread.length - 1];
    void (last && "text" in last ? last.text : "");
    void tick().then(() => threadEl && (threadEl.scrollTop = threadEl.scrollHeight));
  });

  async function activate() {
    const key = keyInput;
    keyInput = ""; // the key does not stay in the interface
    await ai.activate(key);
  }

  function send() {
    if (!canSend) return;
    const text = input;
    input = "";
    void ai.send(text);
  }

  async function deactivate() {
    const ok = await confirmAction(
      "Désactiver l’assistant IA ?\n\nLa clé d’API est supprimée du trousseau de cet ordinateur et la conversation est effacée. Vous pourrez le réactiver avec une clé.",
      "Désactiver l’assistant",
      "Désactiver"
    );
    if (ok) await ai.deactivate();
  }

  function pillMenu(e: MouseEvent, items: MenuEntry[]) {
    e.stopPropagation();
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    contextMenu.showAt(b.left, b.top - 8 - items.length * 30, items);
  }
  const modelMenu = (e: MouseEvent) =>
    pillMenu(
      e,
      ai.models.map((m) => ({ label: (m.id === ai.model ? "✓ " : "") + m.label, action: () => ai.chooseModel(m.id) }))
    );
  const effortMenu = (e: MouseEvent) =>
    pillMenu(
      e,
      (specOf(ai.model)?.efforts ?? []).map((l) => ({ label: (l === ai.effort ? "✓ " : "") + EFFORT_LABELS[l], action: () => ai.chooseEffort(l) }))
    );

  const stopNote: Record<string, string> = {
    max_tokens: "Réponse interrompue : la longueur maximale est atteinte.",
    refusal: "L’IA a refusé de répondre à cette demande.",
    cancelled: "Interrompu."
  };
  const tokens = (n: number) => n.toLocaleString("fr-FR");
</script>

{#if !ai.enabled}
  <div class="ai-start">
    <p class="lead">Une IA de type Claude lit le texte que vous choisissez — sélection, scène, chapitre ou roman — et vous fait des suggestions.</p>
    {#if !inTauri()}
      <p class="note">L’assistant n’est disponible que dans l’application, pas dans le navigateur.</p>
    {:else}
      <p class="note">
        Elle utilise <b>votre propre clé d’API Anthropic</b> (distincte d’un abonnement Claude.ai, facturée à l’usage), à créer sur console.anthropic.com. La clé est gardée dans le
        <b>trousseau de cet ordinateur</b> : jamais dans le projet ni dans un dossier synchronisé.
      </p>
      <p class="note">Le texte de la portée choisie est envoyé à Anthropic à chaque demande, et à rien d’autre.</p>
      <label class="key-field" for="ai-key">Clé d’API</label>
      <input
        id="ai-key"
        type="password"
        autocomplete="off"
        spellcheck="false"
        placeholder="sk-ant-…"
        bind:value={keyInput}
        onkeydown={(e) => e.key === "Enter" && keyInput.trim() && !ai.activating && void activate()}
      />
      {#if ai.activationError}<p class="error">{ai.activationError}</p>{/if}
      <div class="center-actions start-actions">
        <button class="btn primary" disabled={!keyInput.trim() || ai.activating || !ai.checked} onclick={() => void activate()}>
          {ai.activating ? "Vérification…" : "Activer l’assistant"}
        </button>
      </div>
    {/if}
  </div>
{:else}
  <div class="ai-header">
    <div class="ai-scope-row">
      <Icon name="target" size={15} />
      <div class="segmented" role="group" aria-label="Portée">
        <button
          class="sel"
          class:active={ai.scope === "selection"}
          disabled={!selection && ai.scope !== "selection"}
          title={selection ? "Sélection" : "Sélectionnez du texte dans l’éditeur"}
          onclick={() => (ai.scope = "selection")}
        >
          {selection || "Sélection"}
        </button>
        {#each scopes as s (s.id)}
          <button class:active={ai.scope === s.id} onclick={() => (ai.scope = s.id)}>{s.label}</button>
        {/each}
      </div>
    </div>
    {#if ai.scope === "novel"}
      <div class="warn">
        <Icon name="warn" size={16} />
        <div>
          <b>Portée « roman »{#if ai.novelCounting} : comptage…{:else if ai.novelTokens !== null} : ≈ {tokens(ai.novelTokens)} tokens{/if}</b><br />
          Tout le texte sera envoyé à l’IA{ai.novelConfirmed ? "." : " : confirmez pour continuer."}
          {#if !ai.novelConfirmed}
            <div class="row-actions" style="margin-top:8px"><button class="btn primary" onclick={() => ai.confirmNovel()}>Confirmer</button></div>
          {/if}
        </div>
      </div>
    {/if}
  </div>

  <div class="ai-thread" bind:this={threadEl}>
    {#if !ai.thread.length}
      <p class="empty">Posez une question sur votre texte ou demandez une suggestion. L’assistant ne modifie pas le texte : il vous propose, vous appliquez.</p>
    {/if}
    {#each ai.thread as t, i (i)}
      {#if t.role === "user"}
        <div class="ai-msg user">
          <p>{t.text}</p>
          {#if t.label}<span class="attached">Texte joint : {t.label}</span>{/if}
        </div>
      {:else}
        <div class="ai-msg assistant">
          {#if t.text}<p class="reply">{t.text}</p>{:else if !t.error && !t.stop}<p class="waiting">…</p>{/if}
          {#if t.error}<p class="error">{t.error}</p>{/if}
          {#if t.stop && stopNote[t.stop]}<p class="note-stop">{stopNote[t.stop]}</p>{/if}
          {#if t.usage && t.usage.input + t.usage.output > 0 && (t.stop || t.error)}
            <div class="ai-tokens">Envoyés {tokens(t.usage.input)} · Reçus {tokens(t.usage.output)} tokens</div>
          {/if}
        </div>
      {/if}
    {/each}
  </div>

  <div class="ai-composer">
    <div class="ai-input-row">
      <textarea
        rows="3"
        placeholder="Demandez une suggestion…"
        bind:value={input}
        onkeydown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
      ></textarea>
      {#if ai.sending}
        <button class="ai-send stop" title="Interrompre" aria-label="Interrompre" onclick={() => void ai.cancel()}><Icon name="max" size={13} /></button>
      {:else}
        <button class="ai-send" title={canSend ? "Envoyer" : whyNot || "Envoyer"} aria-label="Envoyer" disabled={!canSend} onclick={send}>
          <Icon name="arrow-up" size={15} />
        </button>
      {/if}
    </div>
  </div>
  <div class="ai-pill-row">
    <button class="ai-pill" title="Modèle" onclick={modelMenu}>{ai.modelLabel}<Icon name="down" size={11} /></button>
    {#if ai.effort}
      <button class="ai-pill" title="Effort de réflexion" onclick={effortMenu}>Effort : {EFFORT_LABELS[ai.effort]}<Icon name="down" size={11} /></button>
    {/if}
  </div>
  <div class="ai-foot">
    {#if whyNot && input.trim()}<span class="hint">{whyNot}</span>{/if}
    <button class="link" onclick={() => void deactivate()}>Désactiver l’assistant</button>
  </div>
{/if}

<style>
  .ai-start {
    padding: 14px 14px 18px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow: auto;
  }
  .ai-start .lead {
    margin: 0;
    line-height: 1.5;
  }
  .ai-start .note {
    margin: 0;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
  }
  .key-field {
    margin-top: 6px;
    font-weight: 600;
    font-size: 12px;
    color: var(--muted);
  }
  .error {
    margin: 0;
    color: #c42b1c;
    font-size: 12px;
    line-height: 1.4;
  }
  .start-actions {
    margin-top: 6px;
  }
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
  .segmented button:hover:not(:disabled) {
    color: var(--text);
  }
  .segmented button:disabled {
    opacity: 0.5;
    cursor: default;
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
  .empty {
    margin: 0;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
  }
  .ai-msg p {
    margin: 0 0 6px;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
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
  .attached {
    display: block;
    margin-top: 4px;
    font-size: 11px;
    color: var(--muted);
  }
  .ai-msg.assistant {
    align-self: stretch;
    color: var(--text);
  }
  .waiting {
    color: var(--muted);
  }
  .note-stop {
    color: var(--muted);
    font-size: 12px;
    font-style: italic;
  }
  .ai-tokens {
    font-size: 11px;
    color: var(--muted);
    margin-top: 8px;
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
  .ai-send:hover:not(:disabled) {
    background: var(--accent);
    color: var(--on-accent);
  }
  .ai-send:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .ai-pill-row {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    margin: 0 12px 6px;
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
  .ai-foot {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 0 12px 10px;
    min-height: 18px;
  }
  .hint {
    color: var(--muted);
    font-size: 11px;
  }
  .link {
    margin-left: auto;
    color: var(--faint);
    font-size: 11px;
    text-decoration: underline;
  }
  .link:hover {
    color: var(--accent);
  }
</style>
