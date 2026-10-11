<script lang="ts">
  // The pane of the footnotes, at the foot of the editor (B11): the text of the note that is open, with the buttons to go
  // to the note before or after, to delete it and to close the pane. Also the bubble that shows a note when the pointer
  // rests on its call.
  import { t } from "$lib/i18n";
  import Icon from "$lib/components/Icon.svelte";
  import NoteEditor from "./NoteEditor.svelte";
  import { textMenu } from "$lib/editor/textMenu";
  import { around, noteBeyondScreen } from "$lib/editor/noteToggle";
  import { doc } from "$lib/stores/document.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { panels } from "$lib/stores/panels.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { revealNote } from "$lib/editor/revealNote";
  import { confirmDelete } from "$lib/project/api";
  import { plainText } from "$lib/project/inline";

  const ref = $derived(notesPane.open);
  const note = $derived(notesPane.noteOf(ref));
  const n = $derived(ref ? notesPane.numberOf(ref) : 0);
  const before = $derived(ref ? notesPane.neighbour(-1) : null);
  const after = $derived(ref ? notesPane.neighbour(1) : null);
  const hasText = $derived(!!note?.paragraphs.some((p) => p.trim() !== ""));

  // The note is gone (its call was deleted, the chapter was read again from disk): the pane has nothing to show.
  $effect(() => {
    if (ref && (!note || !n)) notesPane.close();
  });

  // The pane is as high as the author made it, like the side panels are as wide: a handle on its top edge.
  let section: HTMLElement | undefined = $state();
  let dragging = $state(false);
  function startResize(e: PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragging = true;
  }
  function moveResize(e: PointerEvent) {
    if (!dragging || !section) return;
    panels.setNoteHeight(section.getBoundingClientRect().bottom - e.clientY);
  }

  /** Closing puts the cursor back in the text, right after the call. */
  function close() {
    const open = notesPane.open;
    notesPane.close();
    if (open) activeEditor.focusCall(open.sceneId, open.label);
  }

  /** The violet bubble of a call pulses a little, to draw the eye to it (the target button). */
  function pulse(target: NonNullable<typeof before>) {
    const el = activeEditor.callElement(target.sceneId, target.label);
    if (!el) return;
    el.classList.remove("fn-pulse");
    void (el as HTMLElement).offsetWidth; // (so that the animation starts again when the target is pressed twice)
    el.classList.add("fn-pulse");
    setTimeout(() => el.classList.remove("fn-pulse"), 1600);
  }

  async function go(target: typeof before, open = true) {
    if (!target) return;
    if (open) notesPane.show(target);
    await revealNote(target);
    // the text follows the note: its cursor is at the call (the focus stays in the note), and the scene and the chapter that
    // the call is in are the current ones, marked in the navigation
    activeEditor.placeCursorAtCall(target.sceneId, target.label);
    doc.setCurrentScene(target.sceneId);
    doc.select(target.sceneId);
    doc.readingId = target.sceneId;
    doc.readingPinned = true;
    if (!open) pulse(target);
  }

  async function remove() {
    if (!ref || !note) return;
    if (hasText && !(await confirmDelete(t("Delete the note {n}?\n\nIts text will be lost.", { n }), t("Delete the note")))) return;
    const { sceneId, label } = ref;
    notesPane.close();
    activeEditor.deleteNote(sceneId, label);
  }

  // With no note open the arrows reach the nearest note above or below the screen: asked again as the page scrolls.
  let scrolled = $state(0);
  $effect(() => {
    if (!notesPane.empty) return;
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
    if (!notesPane.empty) return { above: false, below: false };
    const there = around();
    return { above: there.above.length > 0, below: there.below.length > 0 };
  });

  const bubbleText = $derived.by(() => {
    const b = notesPane.bubble;
    const shown = b ? notesPane.noteOf(b) : undefined;
    if (!shown) return null;
    const paragraphs = shown.paragraphs.map((p) => plainText(p)).filter((p) => p.trim() !== "");
    return paragraphs.length ? paragraphs : [t("(empty note)")];
  });
</script>

{#if ref && note && n}
  <section class="note-pane" style="height:{panels.noteHeight}px" bind:this={section} aria-label={t("Note {n}", { n })}>
    <div
      class="resizer"
      class:drag={dragging}
      role="separator"
      aria-orientation="horizontal"
      title={t("Resize (double-click: default size)")}
      onpointerdown={startResize}
      onpointermove={moveResize}
      onpointerup={() => (dragging = false)}
      onpointercancel={() => (dragging = false)}
      ondblclick={() => panels.resetNoteHeight()}
    ></div>
    <header>
      <span class="title">{t("Note {n}", { n })}</span>
      <div class="actions nav">
        <button class="act" title={t("Previous note")} aria-label={t("Previous note")} disabled={!before} onclick={() => void go(before)}><Icon name="left" size={15} /></button>
        <button class="act target" title={t("Back to the open note")} aria-label={t("Back to the open note")} onclick={() => void go(ref, false)}><Icon name="target" size={15} /></button>
        <button class="act" title={t("Next note")} aria-label={t("Next note")} disabled={!after} onclick={() => void go(after)}><Icon name="right" size={15} /></button>
      </div>
      <div class="actions end">
        <button class="act" title={t("Delete the note")} aria-label={t("Delete the note")} disabled={exchange.locked} onclick={() => void remove()}><Icon name="trash" size={15} /></button>
      </div>
    </header>
    {#key `${ref.sceneId}:${ref.label}:${doc.chapterOf(ref.sceneId)?.rev ?? 0}:${doc.findScene(ref.sceneId)?.rev ?? 0}:${note.rev ?? 0}`}
      <div class="note-body" lang={doc.language} oncontextmenu={textMenu} role="presentation">
        <NoteEditor sceneId={ref.sceneId} label={ref.label} paragraphs={note.paragraphs} onescape={close} />
      </div>
    {/key}
  </section>
{/if}

{#if !(ref && note && n) && notesPane.empty}
  <!-- no note is open: no header, only the arrows (to the nearest note above or below the screen) and the target, which waits for an open note -->
  <section class="note-pane" style="height:{panels.noteHeight}px" bind:this={section} aria-label={t("Notes")}>
    <div
      class="resizer"
      class:drag={dragging}
      role="separator"
      aria-orientation="horizontal"
      title={t("Resize (double-click: default size)")}
      onpointerdown={startResize}
      onpointermove={moveResize}
      onpointerup={() => (dragging = false)}
      onpointercancel={() => (dragging = false)}
      ondblclick={() => panels.resetNoteHeight()}
    ></div>
    <div class="empty-note">
      <div class="actions">
        <button class="act" title={t("Previous note")} aria-label={t("Previous note")} disabled={!beyond.above} onclick={() => void go(noteBeyondScreen(-1))}><Icon name="left" size={15} /></button>
        <button class="act target" title={t("Back to the open note")} aria-label={t("Back to the open note")} disabled><Icon name="target" size={15} /></button>
        <button class="act" title={t("Next note")} aria-label={t("Next note")} disabled={!beyond.below} onclick={() => void go(noteBeyondScreen(1))}><Icon name="right" size={15} /></button>
      </div>
      <div class="none">{t("No note open")}</div>
    </div>
  </section>
{/if}

{#if notesPane.bubble && bubbleText}
  <div class="bubble" role="tooltip" style="left:clamp(190px, {notesPane.bubble.x}px, calc(100vw - 190px)); top:{notesPane.bubble.y}px">
    {#each bubbleText as paragraph}<p>{paragraph}</p>{/each}
  </div>
{/if}

<style>
  .note-pane {
    flex: none;
    max-height: 80%;
    min-height: 0;
    position: relative;
    display: flex;
    flex-direction: column;
    background: var(--paper);
    box-shadow: 0 -4px 12px rgb(0 0 0 / 0.06);
  }
  /* the handle of the side panels, lying down: a line that thickens and takes the accent colour under the pointer */
  .resizer {
    position: absolute;
    left: 0;
    right: 0;
    top: -3px;
    height: 7px;
    z-index: 4;
    cursor: row-resize;
    touch-action: none;
  }
  .resizer::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: 3px;
    height: 1px;
    background: var(--border);
    transition: all 0.1s;
  }
  .resizer:hover::after,
  .resizer.drag::after {
    top: 2px;
    height: 3px;
    background: var(--accent);
    border-radius: 2px;
  }
  /* the title on the left, the arrows and the target centred on the editor, the bin on the right */
  header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding: 4px 0 0;
  }
  /* (the margins sit on the cells, so that the middle one is centred on the whole width of the pane) */
  header .title {
    padding-left: 24px;
  }
  .actions.end {
    justify-self: end;
    padding-right: 12px;
  }
  .title {
    font-size: 12px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--note);
  }
  .actions {
    display: flex;
    gap: 2px;
  }
  .act {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: none;
    background: none;
    border-radius: var(--radius);
    color: var(--muted);
    cursor: pointer;
  }
  .act:hover:not(:disabled) {
    background: var(--panel);
    color: var(--text);
  }
  .act:disabled {
    opacity: 0.35;
    cursor: default;
  }
  /* the target: in the violet of the notes, softer than the arrows */
  .act.target {
    color: var(--note);
    opacity: 0.6;
  }
  .act.target:hover:not(:disabled) {
    color: var(--note);
    opacity: 1;
  }
  .act.target:disabled {
    opacity: 0.3;
  }
  .empty-note {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: var(--muted);
  }
  .none {
    font-size: 13px;
  }
  .note-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 4px 24px 14px;
    font-family: var(--text-font);
    font-size: 15px;
    line-height: 1.5;
  }
  .bubble {
    position: fixed;
    z-index: 30;
    transform: translate(-50%, calc(-100% - 8px));
    width: max-content;
    max-width: 380px;
    max-height: 9.5em;
    overflow: hidden;
    padding: 8px 12px;
    background: var(--paper);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.14);
    font-family: var(--text-font);
    font-size: 14px;
    line-height: 1.45;
    pointer-events: none;
  }
  .bubble p {
    margin: 0 0 4px;
  }
  .bubble p:last-child {
    margin: 0;
  }
</style>
