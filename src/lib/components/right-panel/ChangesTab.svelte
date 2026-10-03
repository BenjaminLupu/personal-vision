<script lang="ts">
  import { t, tn } from "$lib/i18n";
  // The modifications Claude proposed, waiting for the author: one at a time (counter, arrows, round
  // validate / refuse), or all at once. The same grammar as Chercher/remplacer.
  import Icon from "$lib/components/Icon.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { parseInline, plainText } from "$lib/project/inline";
  import { revealChange } from "$lib/exchange/reveal";
  import * as api from "$lib/project/api";

  const placed = $derived(exchange.placed);
  const current = $derived(exchange.current);
  const index = $derived(current ? placed.findIndex((c) => c.key === current.key) + 1 : 0);
  const batch = $derived(exchange.batches.find((b) => b.name === current?.batch));

  /** Where the modification is: "Chapitre 2 · scène 4 « La tempête »". */
  const where = $derived.by(() => {
    const place = current?.place;
    const scene = place && doc.findScene(place.sceneId);
    if (!place || !scene) return "";
    const chapter = doc.chapterOf(place.sceneId);
    const head = chapter && !doc.hideChapters ? `${doc.chapterLabel(chapter.id)} · ` : "";
    return head + t("scène {n} « {title} »", { n: doc.sceneNumber(scene.id), title: scene.title });
  });

  const text = (markdown: string) => parseInline(markdown).map((s) => (s.br ? "\n" : s.text)).join("");

  function since(iso: string | undefined): string {
    const time = iso ? Date.parse(iso) : NaN;
    if (Number.isNaN(time)) return "";
    const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
    if (minutes < 1) return t("à l’instant");
    if (minutes < 60) return t("il y a {n} min", { n: minutes });
    const hours = Math.round(minutes / 60);
    return hours < 24 ? t("il y a {n} h", { n: hours }) : t("il y a {n} j", { n: Math.round(hours / 24) });
  }

  function move(by: 1 | -1) {
    const next = exchange.step(by);
    void revealChange(next?.key ?? null);
  }

  /** Validating or refusing goes on to the next modification, and the page follows. */
  async function decide(decision: "accepted" | "rejected") {
    if (!current) return;
    const keys = placed.map((c) => c.key);
    const next = keys[keys.indexOf(current.key) + 1] ?? keys[keys.indexOf(current.key) - 1] ?? null;
    await exchange.decide([current.key], decision);
    if (next) {
      exchange.select(next);
      void revealChange(next);
    }
  }

  async function decideAll(decision: "accepted" | "rejected") {
    const n = placed.length;
    if (!n) return;
    const message =
      decision === "accepted"
        ? tn(n, "Appliquer la modification proposée au texte ?", "Appliquer les {n} modifications proposées au texte ?")
        : tn(n, "Refuser la modification proposée ? Le texte d’origine est conservé.", "Refuser les {n} modifications proposées ? Le texte d’origine est conservé.");
    if (!(await api.confirmAction(message, decision === "accepted" ? t("Tout valider") : t("Tout refuser"), decision === "accepted" ? t("Valider") : t("Refuser")))) return;
    await exchange.decide(placed.map((c) => c.key), decision);
  }

  const locked = $derived(exchange.locked);
</script>

{#if current}
  <div class="panel-section">
    <div class="panel-section-label">{t("Modifications proposées")}</div>
    {#if locked}<div class="lock-note">{t("Valider ou refuser sera possible quand Claude aura terminé.")}</div>{/if}
    {#if batch}<div class="source">{t("Par {author}", { author: batch.by })}{#if since(batch.created)}&nbsp;· {since(batch.created)}{/if}</div>{/if}
    <div class="nav-count">
      <button class="round-btn sm" title={t("Modification précédente")} aria-label={t("Modification précédente")} disabled={placed.length < 2} onclick={() => move(-1)}>
        <Icon name="left" size={16} />
      </button>
      <div class="count" aria-live="polite"><b>{index}</b> {t("sur")} <b>{placed.length}</b> {tn(placed.length, "modification", "modifications")}</div>
      <button class="round-btn sm" title={t("Modification suivante")} aria-label={t("Modification suivante")} disabled={placed.length < 2} onclick={() => move(1)}>
        <Icon name="right" size={16} />
      </button>
    </div>
  </div>

  <div class="panel-section">
    <button class="where" title={t("Aller à cette modification")} onclick={() => void revealChange(current.key)}>{where}</button>
    <div class="card">
      <div class="side">{t("Avant")}</div>
      <div class="txt before" class:none={!current.change.before}>{current.change.before ? plainText(current.change.before) : t("(rien : ajout)")}</div>
      <div class="side">{t("Après")}</div>
      <div class="txt after" class:none={!current.change.after}>{current.change.after ? text(current.change.after) : t("(supprimé)")}</div>
    </div>
    {#if current.change.why}<div class="why">{t("Motif : {why}", { why: current.change.why })}</div>{/if}
    <div class="round-actions">
      <button class="round-btn accept" title={t("Valider cette modification")} aria-label={t("Valider")} disabled={locked} onclick={() => void decide("accepted")}>
        <Icon name="check" size={16} />
      </button>
      <button class="round-btn reject" title={t("Refuser cette modification (le texte d’origine est conservé)")} aria-label={t("Refuser")} disabled={locked} onclick={() => void decide("rejected")}>
        <Icon name="x" size={16} />
      </button>
    </div>
  </div>

  <div class="panel-section">
    <div class="center-actions both">
      <button class="btn" disabled={locked} onclick={() => void decideAll("accepted")}>{t("Tout valider")}</button>
      <button class="btn" disabled={locked} onclick={() => void decideAll("rejected")}>{t("Tout refuser")}</button>
    </div>
  </div>
{:else if !exchange.obsolete.length}
  <div class="empty">
    <Icon name="check" size={28} />
    <div>{exchange.batches.length || exchange.ending ? t("Toutes les modifications ont été traitées.") : t("Aucune modification en attente.")}</div>
  </div>
{/if}

{#if exchange.obsolete.length}
  <div class="panel-section">
    <div class="panel-section-label">{t("Ne s’appliquent plus")}</div>
    <div class="note">{t("Le texte a changé depuis la proposition : elles ne seront pas appliquées.")}</div>
    <ul class="obsolete">
      {#each exchange.obsolete as o (o.key)}
        <li><span class="quote">« {plainText(o.change.before) || plainText(o.change.after)} »</span> <span class="why">{o.reason}</span></li>
      {/each}
    </ul>
    <div class="center-actions"><button class="btn" disabled={locked} onclick={() => void exchange.dismissObsolete()}>{t("Les ignorer")}</button></div>
  </div>
{/if}

{#if exchange.refused.length}
  <div class="panel-section">
    <div class="panel-section-label">{t("Lots refusés")}</div>
    <ul class="obsolete">
      {#each exchange.refused as r (r.name)}
        <li><span class="quote">{r.name}</span> <span class="why">{r.error}</span></li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .source,
  .note,
  .why,
  .lock-note {
    font-size: 12px;
    color: var(--muted);
  }
  .lock-note,
  .why {
    font-style: italic;
  }
  .nav-count {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  .count {
    color: var(--muted);
  }
  .count :global(b) {
    color: var(--text);
  }
  .round-actions {
    display: flex;
    justify-content: center;
    gap: 10px;
  }
  .both {
    gap: 8px;
  }
  .where {
    text-align: left;
    font-size: 12px;
    color: var(--muted);
  }
  .where:hover {
    color: var(--accent);
  }
  .card {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    overflow: hidden;
  }
  .side {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    padding: 6px 10px 0;
  }
  .txt {
    padding: 3px 10px 8px;
    font-family: var(--text-font);
    font-size: 14px;
    line-height: 1.45;
    white-space: pre-wrap;
  }
  .txt.before {
    color: var(--del-text);
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }
  .txt.after {
    color: var(--ins-text);
  }
  .txt.none {
    font-family: var(--ui-font);
    font-size: 12px;
    font-style: italic;
    text-decoration: none;
    opacity: 0.8;
  }
  .empty {
    text-align: center;
    color: var(--muted);
    padding: 18px 6px;
  }
  .empty :global(svg) {
    color: var(--ok);
    margin-bottom: 6px;
  }
  .obsolete {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 12px;
  }
  .quote {
    font-family: var(--text-font);
    color: var(--text);
  }
</style>
