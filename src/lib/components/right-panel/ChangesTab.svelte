<script lang="ts">
  import { t, tn } from "$lib/i18n";
  // The modifications Claude proposed, waiting for the author: one at a time (counter, arrows, round
  // validate / refuse), or all at once. The same grammar as Chercher/remplacer.
  import Icon from "$lib/components/Icon.svelte";
  import ActionIcon from "$lib/components/ActionIcon.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { revise, REVISION_SOURCE } from "$lib/stores/revise.svelte";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { parseInline, plainText } from "$lib/project/inline";
  import { revealChange } from "$lib/exchange/reveal";
  import { paragraphsText } from "$lib/exchange/locate";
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
    // (a raw text has no title and no number)
    const label = scene.kind === "body" ? head.replace(/ · $/, "") || t("Text without scenes") : scene.kind === "raw" ? head + t("Raw text") : scene.kind === "epigraph" ? head + t("Epigraph") : head + t("scene {n} “{title}”", { n: doc.sceneNumber(scene.id), title: scene.title });
    // a modification in a footnote says which note
    if (place.title === "project") return t("Title of the project");
    if (place.title) return `${label} · ${t("Title")}`;
    if (current?.change.call) return `${label} · ${current.change.call === "add" ? t("New footnote") : t("Footnote removed")}`;
    return place.note ? `${label} · ${t("Note {n}", { n: notesPane.numberOf({ sceneId: place.sceneId, label: place.note }) })}` : label;
  });

  const text = (markdown: string) => parseInline(markdown).map((s) => (s.br ? "\n" : s.text)).join("");

  function since(iso: string | undefined): string {
    const time = iso ? Date.parse(iso) : NaN;
    if (Number.isNaN(time)) return "";
    const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
    if (minutes < 1) return t("just now");
    if (minutes < 60) return t("{n} min ago", { n: minutes });
    const hours = Math.round(minutes / 60);
    return hours < 24 ? t("{n} h ago", { n: hours }) : t("{n} d ago", { n: Math.round(hours / 24) });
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
        ? tn(n, "Apply the proposed change to the text?", "Apply the {n} proposed changes to the text?")
        : tn(n, "Refuse the proposed change? The original text is kept.", "Refuse the {n} proposed changes? The original text is kept.");
    if (!(await api.confirmAction(message, decision === "accepted" ? t("Accept all") : t("Refuse all"), decision === "accepted" ? t("Accept") : t("Refuse")))) return;
    await exchange.decide(placed.map((c) => c.key), decision);
  }

  const locked = $derived(exchange.locked);
</script>

<!-- the mode "Propose changes" (B39): what is typed is kept as proposals, and the text is not changed -->
<div class="panel-section">
  <div class="option">
    <span id="opt-revise" class="option-label">{t("Propose changes")}</span>
    <button class="switch" role="switch" aria-checked={revise.on} aria-labelledby="opt-revise" disabled={locked} onclick={() => void revise.set(!revise.on)}>
      <span class="knob"></span>
    </button>
  </div>
</div>

{#if current}
  <div class="panel-section">
    <div class="panel-section-label">{t("Proposed changes")}</div>
    {#if locked}<div class="lock-note">{t("Accepting or refusing will be possible once Claude has finished.")}</div>{/if}
    {#if batch}
      <!-- (the revisions of a Word document: who made each one, and when, and that it comes from Word) -->
      <div class="source">
        {t("By {author}", { author: batch.source === "word" ? `${current.change.by ?? batch.by} (Word)` : batch.source === REVISION_SOURCE ? ((current.change.by ?? batch.by) === "PersonalVision" ? "PersonalVision" : `${current.change.by ?? batch.by} (PersonalVision)`) : batch.by })}{#if since(batch.source === "word" || batch.source === REVISION_SOURCE ? current.change.at ?? batch.created : batch.created)}&nbsp;· {since(batch.source === "word" || batch.source === REVISION_SOURCE ? current.change.at ?? batch.created : batch.created)}{/if}
      </div>
    {/if}
    <div class="nav-count">
      <button class="nav-arrow" title={t("Previous change")} aria-label={t("Previous change")} disabled={placed.length < 2} onclick={() => move(-1)}>
        <Icon name="left" size={15} />
      </button>
      <div class="count" aria-live="polite"><b>{index}</b> {t("of")} <b>{placed.length}</b> {tn(placed.length, "change", "changes")}</div>
      <button class="nav-arrow" title={t("Next change")} aria-label={t("Next change")} disabled={placed.length < 2} onclick={() => move(1)}>
        <Icon name="right" size={15} />
      </button>
    </div>
  </div>

  <div class="panel-section">
    <button class="where" title={t("Go to this change")} onclick={() => void revealChange(current.key)}>{where}</button>
    <div class="card">
      <div class="side">{t("Before")}</div>
      <div class="txt before" class:none={!current.change.before}>{current.change.call === "remove" ? t("(the call of a footnote)") : current.change.before ? (current.change.paragraphs ? paragraphsText(current.change.before) : current.change.title ? current.change.before : plainText(current.change.before)) : t("(nothing: addition)")}</div>
      <div class="side">{t("After")}</div>
      <div class="txt after" class:none={!current.change.after}>{current.change.call === "add" ? paragraphsText(current.change.after) : current.change.after ? (current.change.paragraphs ? paragraphsText(current.change.after) : current.change.title ? current.change.after : text(current.change.after)) : t("(removed)")}</div>
    </div>
    {#if current.edited}
      <!-- (the green text was corrected in the page: it is what will be written) -->
      <div class="why">
        {t("Text corrected by you.")}
        <button class="link" disabled={locked} onclick={() => exchange.restoreEdit(current.key)}>{t("Restore the proposed text")}</button>
      </div>
    {/if}
    {#if current.change.why}<div class="why">{t("Reason: {why}", { why: current.change.why })}</div>{/if}
    <div class="round-actions">
      <button class="round-btn accept" title={t("Accept this change")} aria-label={t("Accept")} disabled={locked} onclick={() => void decide("accepted")}>
        <ActionIcon name="check" />
      </button>
      <button class="round-btn reject" title={t("Refuse this change (the original text is kept)")} aria-label={t("Refuse")} disabled={locked} onclick={() => void decide("rejected")}>
        <ActionIcon name="x" />
      </button>
    </div>
  </div>

  <div class="panel-section">
    <div class="center-actions both">
      <button class="btn" disabled={locked} onclick={() => void decideAll("accepted")}>{t("Accept all")}</button>
      <button class="btn" disabled={locked} onclick={() => void decideAll("rejected")}>{t("Refuse all")}</button>
    </div>
  </div>
{:else if !exchange.obsolete.length}
  <div class="empty">
    <Icon name="check" size={28} />
    <div>{exchange.batches.length || exchange.ending ? t("All changes have been dealt with.") : t("No changes waiting.")}</div>
  </div>
{/if}

{#if exchange.obsolete.length}
  <div class="panel-section">
    <div class="panel-section-label">{t("No longer apply")}</div>
    <div class="note">{t("The text has changed since they were proposed: they will not be applied.")}</div>
    <ul class="obsolete">
      {#each exchange.obsolete as o (o.key)}
        <li><span class="quote">« {o.change.paragraphs ? paragraphsText(o.change.before || o.change.after) : plainText(o.change.before) || plainText(o.change.after)} »</span> <span class="why">{o.reason}</span></li>
      {/each}
    </ul>
    <div class="center-actions"><button class="btn" disabled={locked} onclick={() => void exchange.dismissObsolete()}>{t("Ignore them")}</button></div>
  </div>
{/if}

{#if exchange.refused.length}
  <div class="panel-section">
    <div class="panel-section-label">{t("Refused batches")}</div>
    <ul class="obsolete">
      {#each exchange.refused as r (r.name)}
        <li><span class="quote">{r.name}</span> <span class="why">{r.error}</span></li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .option-label {
    color: var(--text);
  }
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
