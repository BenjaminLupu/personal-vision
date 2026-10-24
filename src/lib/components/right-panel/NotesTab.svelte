<script lang="ts">
  import { t, tn } from "$lib/i18n";
  // The footnotes (B11), one at a time, as the comments and the changes are: the text of the note that is open, editable as text; a counter
  // and arrows to go from one to the next; the target, which takes the page back to the call of the note (out of the screen); and the bin.
  // "New" puts the call of a new note at the cursor. With no note open the tab says so and the arrows reach the nearest note above or
  // below the screen.
  import { tick } from "svelte";
  import Icon from "$lib/components/Icon.svelte";
  import ActionIcon from "$lib/components/ActionIcon.svelte";
  import NoteEditor from "$lib/components/editor/NoteEditor.svelte";
  import { textMenu } from "$lib/editor/textMenu";
  import { around, createNote, noteBeyondScreen, noteForOpening } from "$lib/editor/noteTab";
  import { revealNote } from "$lib/editor/revealNote";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { revise } from "$lib/stores/revise.svelte";
  import { notesPane, type NoteRef } from "$lib/stores/notesPane.svelte";
  import { confirmDelete } from "$lib/project/api";

  const ref = $derived(notesPane.open);
  const note = $derived(notesPane.noteOf(ref));
  const all = $derived.by(() => {
    void doc.chapters;
    return notesPane.all();
  });
  const index = $derived(ref ? all.findIndex((r) => r.sceneId === ref.sceneId && r.label === ref.label) + 1 : 0);
  const before = $derived(ref ? notesPane.neighbour(-1) : null);
  const after = $derived(ref ? notesPane.neighbour(1) : null);
  const n = $derived(ref ? notesPane.numberOf(ref) : 0);
  const hasText = $derived(!!note?.paragraphs.some((p) => p.trim() !== ""));
  /** The note is being made: "Save" and "Cancel" are there, and the bin only comes when it is saved. */
  const creating = $derived(notesPane.isCreating(ref));

  // The note is gone (its call was deleted, the chapter was read again from disk): nothing is open.
  $effect(() => {
    if (ref && (!note || !n)) notesPane.close();
  });

  // The tab comes out with no note chosen: the one nearest before the cursor, else the first one on the screen.
  $effect(() => {
    if (notesPane.open) return;
    const found = noteForOpening();
    if (found) notesPane.show(found, false);
  });

  /** Where the note is: "Chapitre 2 · scène 4 « La tempête »". */
  const where = $derived.by(() => {
    const scene = ref && doc.findScene(ref.sceneId);
    if (!ref || !scene) return "";
    const chapter = doc.chapterOf(ref.sceneId);
    const head = chapter && !doc.hideChapters ? `${doc.chapterLabel(chapter.id)} · ` : "";
    return scene.kind === "body" ? head.replace(/ · $/, "") || t("Text without scenes") : scene.kind === "raw" ? head + t("Raw text") : scene.kind === "epigraph" ? head + t("Epigraph") : head + t("scene {n} “{title}”", { n: doc.sceneNumber(scene.id), title: scene.title });
  });

  /** The violet bubble of a call pulses a little, to draw the eye to it (the target button). */
  function pulse(target: NoteRef) {
    const el = activeEditor.callElement(target.sceneId, target.label);
    if (!el) return;
    el.classList.remove("fn-pulse");
    void (el as HTMLElement).offsetWidth; // (so that the animation starts again when the target is pressed twice)
    el.classList.add("fn-pulse");
    setTimeout(() => el.classList.remove("fn-pulse"), 1600);
  }

  /** Takes the page to the call of a note; `open`: the note becomes the open one (the arrows). */
  async function go(target: NoteRef | null, open = true) {
    if (!target) return;
    if (open) notesPane.show(target, false);
    await revealNote(target);
    // the text follows the note: its cursor is at the call (the focus stays in the note), and the scene and the chapter that the call is
    // in are the current ones, marked in the navigation
    activeEditor.placeCursorAtCall(target.sceneId, target.label);
    doc.setCurrentScene(target.sceneId);
    doc.select(target.sceneId);
    doc.readingId = target.sceneId;
    doc.readingPinned = true;
    if (!open) pulse(target);
  }

  /** "Save": the note is made (what was typed is in the document already); from now on it can be deleted with the bin. */
  function save() {
    notesPane.flush();
    notesPane.creating = null;
  }

  /** "Cancel": the note that was being made goes, with its call, without asking (nothing was saved). */
  function cancel() {
    if (!ref) return;
    const { sceneId, label } = ref;
    const next = after ?? before;
    notesPane.close();
    activeEditor.deleteNote(sceneId, label);
    if (next) notesPane.show(next, false);
  }

  async function remove() {
    if (!ref || !note) return;
    if (hasText && !(await confirmDelete(t("Delete the note {n}?\n\nIts text will be lost.", { n }), t("Delete the note")))) return;
    const { sceneId, label } = ref;
    const next = after ?? before;
    notesPane.close();
    activeEditor.deleteNote(sceneId, label);
    if (next) notesPane.show(next, false);
  }

  /** Escape in the note puts the cursor back in the text, right after the call. */
  function leave() {
    const open = notesPane.open;
    if (open) activeEditor.focusCall(open.sceneId, open.label);
  }

  // With no note open the arrows reach the nearest note above or below the screen: asked again as the page scrolls.
  let scrolled = $state(0);
  $effect(() => {
    if (notesPane.open) return;
    const page = document.querySelector<HTMLElement>("main.editor");
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => scrolled++);
    };
    page?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      page?.removeEventListener("scroll", onScroll);
    };
  });
  const beyond = $derived.by(() => {
    void scrolled;
    void doc.chapters;
    if (notesPane.open) return { above: false, below: false };
    const there = around();
    return { above: there.above.length > 0, below: there.below.length > 0 };
  });
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Notes")}</div>
  <div class="center-actions">
    <button class="btn" title={t("Put the call of a new note at the cursor")} disabled={exchange.locked} onclick={() => createNote()}>{t("New")}</button>
  </div>
</div>

{#if ref && note && n}
  <div class="panel-section">
    <div class="count" aria-live="polite"><b>{index}</b> {t("of")} <b>{all.length}</b> {tn(all.length, "note", "notes")}</div>
    <div class="nav-count">
      <button class="nav-arrow" title={t("Previous note")} aria-label={t("Previous note")} disabled={!before} onclick={() => void go(before)}><Icon name="left" size={15} /></button>
      <button class="act target" title={t("Back to the open note")} aria-label={t("Back to the open note")} onclick={() => void go(ref, false)}><Icon name="target" size={15} /></button>
      <button class="nav-arrow" title={t("Next note")} aria-label={t("Next note")} disabled={!after} onclick={() => void go(after)}><Icon name="right" size={15} /></button>
    </div>
  </div>

  <div class="panel-section">
    <button class="where" title={t("Go to this note")} onclick={() => void go(ref, false)}>{where}</button>
    {#key `${ref.sceneId}:${ref.label}:${doc.chapterOf(ref.sceneId)?.rev ?? 0}:${doc.findScene(ref.sceneId)?.rev ?? 0}:${note.rev ?? 0}:${revise.stamp(ref.sceneId)}`}
      <div class="note-body card" lang={doc.language} oncontextmenu={textMenu} role="presentation">
        <NoteEditor sceneId={ref.sceneId} label={ref.label} paragraphs={revise.blocksForNote(ref.sceneId, ref.label, note.paragraphs)} onescape={leave} />
      </div>
    {/key}
    {#if creating}
      <div class="row-actions">
        <button class="link" disabled={exchange.locked} onclick={cancel}>{t("Cancel")}</button>
        <button class="link" disabled={!hasText} onclick={save}>{t("Save")}</button>
      </div>
    {:else}
      <div class="round-actions">
        <button class="round-btn reject" title={t("Delete the note")} aria-label={t("Delete the note")} disabled={exchange.locked} onclick={() => void remove()}>
          <ActionIcon name="trash" />
        </button>
      </div>
    {/if}
  </div>
{:else}
  <div class="panel-section">
    <div class="nav-count">
      <button class="nav-arrow" title={t("Previous note")} aria-label={t("Previous note")} disabled={!beyond.above} onclick={() => void go(noteBeyondScreen(-1))}><Icon name="left" size={15} /></button>
      <button class="act target" title={t("Back to the open note")} aria-label={t("Back to the open note")} disabled><Icon name="target" size={15} /></button>
      <button class="nav-arrow" title={t("Next note")} aria-label={t("Next note")} disabled={!beyond.below} onclick={() => void go(noteBeyondScreen(1))}><Icon name="right" size={15} /></button>
    </div>
    <div class="none">{t("No note open")}</div>
  </div>
{/if}

<style>
  .nav-count {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  .count {
    text-align: center;
    color: var(--muted);
    margin-bottom: 4px;
  }
  .count :global(b) {
    color: var(--text);
  }
  .act {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: none;
    background: none;
    border-radius: var(--radius);
    cursor: pointer;
  }
  /* the target: in the violet of the notes, softer than the arrows */
  .act.target {
    color: var(--note);
    opacity: 0.6;
  }
  .act.target:hover:not(:disabled) {
    background: var(--hover);
    opacity: 1;
  }
  .act.target:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .where {
    display: block;
    text-align: left;
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 4px;
    width: 100%;
  }
  .where:hover {
    color: var(--accent);
  }
  .card {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    padding: 8px 10px;
  }
  .note-body {
    font-family: var(--text-font);
    font-size: 15px;
    line-height: 1.5;
  }
  .round-actions {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin-top: 10px;
  }
  /* the links of a note that is being made: as in the tab of the comments */
  .row-actions {
    display: flex;
    gap: 12px;
    justify-content: flex-end;
    margin-top: 6px;
  }
  .link {
    font-size: 12px;
    color: var(--muted);
    padding: 2px 0;
  }
  .link:hover:not(:disabled) {
    color: var(--accent);
  }
  .link:disabled {
    opacity: 0.45;
  }
  .none {
    text-align: center;
    color: var(--muted);
    font-size: 13px;
    margin-top: 8px;
  }
</style>
