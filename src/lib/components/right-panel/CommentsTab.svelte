<script lang="ts">
  import { attention } from "$lib/attention";
  import { accentsField } from "$lib/editor/accentsField";
  import { t, tn } from "$lib/i18n";
  // The comments of the project (BACKLOG.md, B32): one comment at a time, as in the tab of the modifications: the passage it is about,
  // who wrote it and when, its replies; a counter and arrows to go from one to the next (the page follows); round
  // buttons to close the thread or delete it (the cursor stays at the passage, and the tab shows the next comment); and, at the top, the button that comments the passage selected
  // in the text (or the title where the cursor is).
  import { tick, untrack } from "svelte";
  import Icon from "$lib/components/Icon.svelte";
  import ActionIcon from "$lib/components/ActionIcon.svelte";
  import { comments } from "$lib/stores/comments.svelte";
  import { commentsPanel as ui } from "$lib/stores/commentsPanel.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { settings } from "$lib/stores/settings.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { neighbour, readingOrder } from "$lib/comments/order";
  import { dateLabel, type Comment, type Reply } from "$lib/comments/model";
  import { makeAnchor, makeTitleAnchor, titleOf } from "$lib/comments/anchor";
  import { placeCursorAtComment, revealComment } from "$lib/comments/reveal";
  import { commentSelection } from "$lib/comments/compose";
  import * as api from "$lib/project/api";

  // ---- what is shown: the comment that is current, or else the first one; the arrows go through the open ones (and the closed ones
  // too when the switch is on), in reading order
  const rank = (sceneId: string): number => {
    for (const [ci, c] of doc.chapters.entries()) {
      const si = c.scenes.findIndex((s) => s.id === sceneId);
      if (si >= 0) return ci * 100000 + si;
    }
    return Number.MAX_SAFE_INTEGER;
  };
  const ordered = $derived(readingOrder(comments.list, comments.located, rank));
  const open = $derived(ordered.placed.filter((c) => !c.done));
  const orphans = $derived(ordered.orphans);
  /** What the arrows go through. */
  const list = $derived(ui.showClosed ? ordered.placed : open);
  const shown = $derived<Comment | null>((ui.current ? ordered.placed.find((c) => c.id === ui.current) : undefined) ?? list[0] ?? null);
  /** Its rank in the list (0 for a closed one while the closed ones are not in it: a click on its passage in the text brings it here). */
  const index = $derived(shown ? list.findIndex((c) => c.id === shown.id) + 1 : 0);

  // what is shown is the current comment: the text shows it too (its passage is lit)
  $effect(() => {
    const id = shown?.id ?? null;
    if (ui.current !== id) ui.select(id);
  });

  const me = $derived(settings.author.trim());

  /** Where the comment is: "Chapitre 2 · scène 4 « La tempête »", with the note or the title when it is there. */
  function where(c: Comment): string {
    const found = comments.located.get(c.id);
    if (!found?.ok) return t("To be attached");
    const place = found.place;
    if (place.title === "project") return t("Title of the project");
    const scene = doc.findScene(place.sceneId);
    if (!scene) return "";
    const chapter = doc.chapterOf(place.sceneId);
    const head = chapter && !doc.hideChapters ? `${doc.chapterLabel(chapter.id)} · ` : "";
    if (place.title === "chapter") return head ? `${head}${t("Title")}` : t("Title");
    const label = scene.kind === "body" ? head.replace(/ · $/, "") || t("Text without scenes") : scene.kind === "raw" ? head + t("Raw text") : scene.kind === "epigraph" ? head + t("Epigraph") : head + t("scene {n} “{title}”", { n: doc.sceneNumber(scene.id), title: scene.title });
    if (place.title) return `${label} · ${t("Title")}`;
    return place.note ? `${label} · ${t("Note {n}", { n: notesPane.numberOf({ sceneId: place.sceneId, label: place.note }) })}` : label;
  }

  /** What the comment is about, as it is quoted at the top of its card. */
  function quote(c: Comment): string {
    const a = c.anchor;
    if (a.title && a.text) return a.text;
    if (a.title === "project") return doc.projectTitle || t("(no title)");
    if (a.title === "chapter") return doc.chapters.find((x) => x.filename === a.file)?.name ?? "";
    if (a.title === "scene") return a.scene.replace(/^-\d+-\s*/, "");
    return a.text || t("(at this place)");
  }

  // ---- going from one to the next
  async function go(c: Comment | null) {
    if (!c) return;
    ui.select(c.id);
    await revealComment(c.id);
  }
  /** The target: the page goes back to the passage of the comment (out of the screen), and a ring opens around its bubble. */
  async function backToComment(id: string) {
    await revealComment(id);
    for (const bubble of document.querySelectorAll<HTMLElement>(`.cmt-bubble[data-comment="${CSS.escape(id)}"]`)) attention(bubble);
  }
  const move = (way: 1 | -1) => void go(neighbour(list, shown?.id ?? null, way));
  /** The comment that comes after this one, or before it at the end; null when it is the only one. */
  function nextAfter(c: Comment): Comment | null {
    const others = list.filter((x) => x.id !== c.id);
    const at = list.findIndex((x) => x.id === c.id);
    return others[Math.min(Math.max(at, 0), others.length - 1)] ?? null;
  }

  // ---- writing
  let reply = $state<Record<string, string>>({});
  let editing = $state<{ id: string; text: string } | null>(null);
  let draft = $state("");

  /** Whether the name typed in the box of a new comment is kept in the Settings (it is offered when it is not the one that is there). */
  let remember = $state(false);
  const typed = $derived(ui.nameAsked.trim());
  // opening the box: the name of the Settings is in it (to keep, or to change for this comment); with none there, the name is offered for the Settings
  $effect(() => {
    if (!ui.composing) return;
    untrack(() => {
      if (me) ui.nameAsked = me;
      remember = !me;
    });
  });

  /** The name to write under: the one of the box while a comment is written, else the one of the Settings (or, with none there, the one typed last). */
  function author(): string | null {
    const name = ui.composing ? typed || me : me || typed;
    if (!name) {
      toast.show(t("Write your name first: the comments are signed."));
      return null;
    }
    if (ui.composing && remember && name !== me) settings.setAuthor(name);
    return name;
  }

  function startComposing() {
    commentSelection();
  }

  /** A field that grows with its lines, up to a limit (then it scrolls). */
  const MAX_FIELD = 180;
  function fit(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight + 2, MAX_FIELD) + "px";
  }
  /** The action of the field: fitted at the start, and again whenever its text changes from outside (emptied once the reply is sent). */
  function grow(el: HTMLTextAreaElement, _text: string) {
    fit(el);
    return {
      update() {
        void tick().then(() => fit(el));
      }
    };
  }

  /** The box where a comment is written takes the focus as soon as it is there (it is opened by the button, the menu or the shortcut). */
  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  function submitNew() {
    const c = ui.composing;
    const body = draft.trim();
    if (!c || !body) return;
    const by = author();
    if (!by) return;
    const anchor = c.title
      ? makeTitleAnchor(doc.chapters, c.target.sceneId, c.title, { title: titleOf(doc.chapters, c.target.sceneId, c.title, doc.projectTitle), start: c.target.start, end: c.target.end })
      : makeAnchor(doc.chapters, c.target);
    if (!anchor) return;
    const id = comments.add(anchor, body, by);
    ui.composing = null;
    draft = "";
    ui.select(id);
  }

  function sendReply(c: Comment) {
    const body = (reply[c.id] ?? "").trim();
    const by = author();
    if (!body || !by) return;
    comments.reply(c.id, body, by);
    reply = { ...reply, [c.id]: "" };
  }

  /** Closing the thread: the page stays where it is, the cursor goes to the passage that had the comment, and the tab shows the comment that follows
   * without going to it (as when a comment is deleted). */
  function closeThread(c: Comment) {
    const by = author();
    if (!by) return;
    const next = nextAfter(c);
    placeCursorAtComment(c.id);
    comments.setDone(c.id, true, by);
    ui.select(next?.id ?? null);
  }

  async function removeThread(c: Comment) {
    const message = c.replies.length
      ? tn(c.replies.length, "Delete this comment and its reply?", "Delete this comment and its {n} replies?")
      : t("Delete this comment?");
    if (!(await api.confirmAction(message, t("Delete"), t("Delete")))) return;
    // the page stays where it is: the cursor goes to the passage that had the comment, and the tab shows the comment that follows without going to it
    const next = nextAfter(c);
    placeCursorAtComment(c.id); // (before the removal: the place is looked up from the comment)
    comments.remove(c.id);
    ui.select(next?.id ?? null);
  }
  async function removeReply(r: Reply) {
    if (await api.confirmAction(t("Delete this reply?"), t("Delete"), t("Delete"))) comments.remove(r.id);
  }

  function saveEdit() {
    if (editing && editing.text.trim()) comments.edit(editing.id, editing.text.trim());
    editing = null;
  }

  const keyEnter = (e: KeyboardEvent, run: () => void) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run();
    }
  };
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Comments")}</div>
  <div class="center-actions">
    <button class="btn" title={t("Comment the selection")} onclick={startComposing}>{t("New")}</button>
  </div>
  <div class="option">
    <span id="opt-closed" class="option-label">{t("Show the closed comments")}</span>
    <button class="switch" role="switch" aria-checked={ui.showClosed} aria-labelledby="opt-closed" onclick={() => (ui.showClosed = !ui.showClosed)}>
      <span class="knob"></span>
    </button>
  </div>

  {#if ui.composing}
    <div class="card compose">
      <div class="quote">{ui.composing.title ? `${t("Title")} · ` : ""}« {ui.composing.quote} »</div>
      <input class="name" placeholder={t("Your name")} bind:value={ui.nameAsked} aria-label={t("Your name")} />
      {#if typed && typed !== me}
        <label class="keep"><input type="checkbox" bind:checked={remember} /> {t("Keep this name in the Settings")}</label>
      {/if}
      <textarea
        rows="3"
        use:focusOnMount
        use:accentsField
        placeholder={t("Your comment…")}
        bind:value={draft}
        onkeydown={(e) => {
          if (e.key === "Escape") ui.composing = null;
          keyEnter(e, submitNew);
        }}
      ></textarea>
      <div class="row-actions">
        <button class="link" onclick={() => (ui.composing = null)}>{t("Cancel")}</button>
        <button class="link" disabled={!draft.trim()} onclick={submitNew}>{t("Save")}</button>
      </div>
    </div>
  {/if}
</div>

{#if shown && !ui.composing}
  <div class="panel-section">
    <div class="count" aria-live="polite">
      {#if index}<b>{index}</b> {t("of")} <b>{list.length}</b> {tn(list.length, "comment", "comments")}{:else}{t("Closed")}{/if}
    </div>
    <div class="nav-count">
      <button class="nav-arrow" title={t("Previous comment")} aria-label={t("Previous comment")} disabled={!!index && list.length < 2} onclick={() => move(-1)}>
        <Icon name="left" size={15} />
      </button>
      <button class="act target" title={t("Back to the comment")} aria-label={t("Back to the comment")} onclick={() => void backToComment(shown.id)}>
        <Icon name="target" size={15} />
      </button>
      <button class="nav-arrow" title={t("Next comment")} aria-label={t("Next comment")} disabled={!!index && list.length < 2} onclick={() => move(1)}>
        <Icon name="right" size={15} />
      </button>
    </div>
  </div>

  <div class="panel-section">
    <button class="where" title={t("Go to this passage")} onclick={() => void revealComment(shown.id)}>{where(shown)}</button>
    <div class="card" class:done={shown.done} role="presentation" onmouseenter={() => (ui.hot = shown.id)} onmouseleave={() => (ui.hot = null)}>
      <div class="quote" class:point={!shown.anchor.text && !shown.anchor.title}>« {quote(shown)} »</div>
      {@render message(shown, undefined, !!shown.done)}
      {#each shown.replies as r (r.id)}
        <div class="reply">{@render message(r, () => void removeReply(r), !!shown.done)}</div>
      {/each}
      {#if shown.done}
        <div class="closed-note">
          {shown.closed ? t("Closed by {name}, {date}", { name: shown.closed.by, date: dateLabel(shown.closed.at) }) : t("Closed")}
        </div>
      {:else}
        <div class="answer">
          <textarea
            rows="1"
            aria-label={t("Reply")}
            value={reply[shown.id] ?? ""}
            use:grow={reply[shown.id] ?? ""}
            use:accentsField
            oninput={(e) => {
              reply = { ...reply, [shown.id]: e.currentTarget.value };
              fit(e.currentTarget);
            }}
            onkeydown={(e) => keyEnter(e, () => sendReply(shown))}
          ></textarea>
          <div class="center-actions send">
            <button class="btn" disabled={!(reply[shown.id] ?? "").trim()} onclick={() => sendReply(shown)}>{t("Reply")}</button>
          </div>
        </div>
      {/if}
    </div>
    <div class="round-actions">
      {#if shown.done}
        <button class="round-btn" title={t("Open again")} aria-label={t("Open again")} onclick={() => comments.setDone(shown.id, false, me || ui.nameAsked || "")}>
          <ActionIcon name="undo" />
        </button>
      {:else}
        <button class="round-btn accept" title={t("Close the thread")} aria-label={t("Close the thread")} onclick={() => closeThread(shown)}>
          <ActionIcon name="check" />
        </button>
      {/if}
      <button class="round-btn reject" title={t("Delete")} aria-label={t("Delete")} onclick={() => void removeThread(shown)}>
        <ActionIcon name="trash" />
      </button>
    </div>
  </div>
{/if}

{#snippet message(m: Reply, onDelete?: () => void, locked = false)}
  <div class="msg">
    <div class="head">
      <div class="who"><b>{m.wordKey ? `${m.by} (Word)` : m.by}</b><span class="when">{dateLabel(m.at)}{#if m.edited}&nbsp;· {t("edited")}{/if}</span></div>
      {#if editing?.id !== m.id && !locked}
        <div class="msg-actions">
          <button class="round-btn xs" title={t("Edit")} aria-label={t("Edit")} onclick={() => (editing = { id: m.id, text: m.body })}><ActionIcon name="edit" size={13} /></button>
          {#if onDelete}<button class="round-btn xs reject" title={t("Delete")} aria-label={t("Delete")} onclick={onDelete}><ActionIcon name="trash" size={13} /></button>{/if}
        </div>
      {/if}
    </div>
    {#if editing?.id === m.id}
      <textarea rows="3" use:accentsField bind:value={editing.text} onkeydown={(e) => keyEnter(e, saveEdit)}></textarea>
      <div class="row-actions">
        <button class="link" onclick={() => (editing = null)}>{t("Cancel")}</button>
        <button class="link" onclick={saveEdit}>{t("Save")}</button>
      </div>
    {:else}
      <div class="body">{m.body}</div>
    {/if}
  </div>
{/snippet}

{#if orphans.length}
  <div class="panel-section">
    <div class="panel-section-label">{t("To be attached")}</div>
    <div class="note">{t("The text they were about has changed outside the editor: they are kept here until you delete them.")}</div>
    {#each orphans as c (c.id)}
      <div class="card orphan">
        <div class="quote">« {c.anchor.text || quote(c)} »</div>
        {@render message(c, () => void removeThread(c))}
      </div>
    {/each}
  </div>
{/if}

{#if !shown && !ui.composing && !orphans.length}
  <div class="empty" class:dealt-with={comments.list.length > 0}>
    <Icon name={comments.list.length ? "check" : "comment"} size={28} />
    <div>{comments.list.length ? t("All comments have been dealt with.") : t("No comments yet. Select a passage in the text, then “New”.")}</div>
  </div>
{/if}

{#if comments.problems.length}
  <div class="panel-section">
    <div class="note warn">{comments.problems.join(" ")}</div>
  </div>
{/if}

<style>
  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 10px;
  }
  .option-label {
    color: var(--text);
  }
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
  /* the target: in the brown of the comments, softer than the arrows */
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
  .act.target {
    color: var(--warn);
    opacity: 0.6;
  }
  .act.target:hover:not(:disabled) {
    background: var(--hover);
    opacity: 1;
  }
  .round-actions {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin-top: 10px;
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
  .card.done {
    background: var(--hover);
    opacity: 0.85;
  }
  .quote {
    font-family: var(--text-font);
    font-style: italic;
    font-size: 13px;
    color: var(--muted);
    border-left: 3px solid color-mix(in srgb, var(--warn) 70%, transparent);
    padding-left: 8px;
    margin-bottom: 8px;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
  }
  .quote.point {
    border-left-style: dotted;
  }
  .card.done .quote {
    border-left-color: var(--faint);
  }
  /* the author and the date on the left, the icons of the message (edit, delete) at the top right */
  .head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 8px;
  }
  /* the icons of a message show only while the pointer is on it (or the keyboard is in it): the room is kept, nothing moves */
  .msg-actions {
    display: flex;
    gap: 4px;
    flex: none;
    opacity: 0;
    transition: opacity 0.12s;
  }
  .msg:hover > .head .msg-actions,
  .msg:focus-within > .head .msg-actions {
    opacity: 1;
  }
  .who {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: baseline;
    font-size: 12px;
  }
  .when {
    color: var(--muted);
    font-size: 11px;
  }
  .body {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    margin: 2px 0 4px;
  }
  /* the replies are one column under the comment, a thin bar and a small fixed indent: they never get narrower */
  .reply {
    margin-top: 8px;
    padding-left: 8px;
    border-left: 2px solid var(--border);
  }
  .answer {
    margin-top: 8px;
  }
  .answer textarea {
    display: block; /* (no line box under the field: it is as high as one line) */
    resize: none; /* it grows with the lines typed */
    overflow-y: auto;
  }
  .send {
    margin-top: 6px;
  }
  textarea,
  .name {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    padding: 5px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    resize: vertical;
  }
  .name {
    margin-bottom: 6px;
  }
  .keep {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: -2px 0 6px;
    font-size: 12px;
    color: var(--muted);
  }
  .row-actions {
    display: flex;
    gap: 12px;
    justify-content: flex-end;
    margin-top: 6px;
  }
  .closed-note {
    margin-top: 8px;
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    color: var(--muted);
  }
  .compose {
    margin-top: 10px;
  }
  .note {
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 8px;
  }
  .note.warn {
    color: var(--warn);
  }
  .orphan {
    margin-top: 8px;
  }
  .empty {
    text-align: center;
    color: var(--muted);
    padding: 18px 6px;
  }
  .empty :global(svg) {
    margin-bottom: 6px;
  }
  /* the green tick says that everything is dealt with; with no comment at all, the picto stays neutral */
  .empty.dealt-with :global(svg) {
    color: var(--ok);
  }
</style>
