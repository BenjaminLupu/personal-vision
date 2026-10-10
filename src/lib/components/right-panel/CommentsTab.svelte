<script lang="ts">
  import { t, tn } from "$lib/i18n";
  // The comments of the project (BACKLOG.md, B32): one comment at a time, as in the tab of the modifications: the passage it is about,
  // who wrote it and when, its replies and reactions; a counter and arrows to go from one to the next (the page follows); round
  // buttons to close the thread or delete it, which go on to the next; and, at the top, the button that comments the passage selected
  // in the text (or the title where the cursor is).
  import Icon from "$lib/components/Icon.svelte";
  import { comments } from "$lib/stores/comments.svelte";
  import { commentsPanel as ui } from "$lib/stores/commentsPanel.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { settings } from "$lib/stores/settings.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { neighbour, readingOrder } from "$lib/comments/order";
  import { REACTIONS, dateLabel, reactionGroups, type Comment, type Reply } from "$lib/comments/model";
  import { makeAnchor, makeTitleAnchor, titleOf } from "$lib/comments/anchor";
  import { revealComment } from "$lib/comments/reveal";
  import { offsetIn, textblocks } from "$lib/editor/positions";
  import { blockText } from "$lib/search/engine";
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
    const label = scene.kind === "raw" ? head + t("Raw text") : head + t("scene {n} “{title}”", { n: doc.sceneNumber(scene.id), title: scene.title });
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
  const move = (way: 1 | -1) => void go(neighbour(list, shown?.id ?? null, way));
  /** The comment that comes after this one, or before it at the end; null when it is the only one. */
  function nextAfter(c: Comment): Comment | null {
    const others = list.filter((x) => x.id !== c.id);
    const at = list.findIndex((x) => x.id === c.id);
    return others[Math.min(Math.max(at, 0), others.length - 1)] ?? null;
  }
  /** Goes on to the comment that follows (or shows nothing when there is none). */
  function afterRemoval(next: Comment | null) {
    if (next) void go(next);
    else ui.select(null);
  }

  // ---- writing
  let reply = $state<Record<string, string>>({});
  let editing = $state<{ id: string; text: string } | null>(null);
  let draft = $state("");

  /** The name to write under; asks once when the settings have none. */
  function author(): string | null {
    if (me) return me;
    const asked = ui.nameAsked.trim();
    if (!asked) {
      toast.show(t("Write your name first: the comments are signed."));
      return null;
    }
    settings.setAuthor(asked);
    return asked;
  }

  /** `start` to `end` of `text` without the spaces at its ends (a double click takes the space after the word): unchanged when it is only spaces. */
  function trimmed(text: string, start: number, end: number): { start: number; end: number } {
    const part = text.slice(start, end);
    const lead = part.length - part.trimStart().length;
    const tail = part.length - part.trimEnd().length;
    return lead + tail >= part.length ? { start, end } : { start: start + lead, end: end - tail };
  }

  /** The passage selected in the text, as a place in its scene; null (and a message) when there is none that can be commented. */
  function selection(): NonNullable<typeof ui.composing> | null {
    // the cursor was last in a title: the comment is about the words selected in it, or about the whole title
    const inTitle = activeEditor.title;
    if (inTitle) {
      const named = titleOf(doc.chapters, inTitle.sceneId, inTitle.kind, doc.projectTitle);
      const { start, end } = trimmed(named, Math.min(inTitle.start, named.length), Math.min(inTitle.end, named.length));
      const words = named.slice(start, end);
      const whole = !words.trim() || words === named;
      return {
        target: { sceneId: inTitle.sceneId, block: -1, start: whole ? 0 : start, end: whole ? 0 : end },
        quote: (whole ? named : words) || t("(no title)"),
        title: inTitle.kind
      };
    }
    const view = activeEditor.view;
    const sceneId = view ? activeEditor.sceneIdOf(view) : null;
    if (!view || !sceneId || activeEditor.inNote) {
      toast.show(t("Select a passage in the text, or put the cursor in a title, first."));
      return null;
    }
    const { from, to } = view.state.selection;
    const resolvedFrom = view.state.doc.resolve(from);
    const resolvedTo = view.state.doc.resolve(to);
    if (!resolvedFrom.sameParent(resolvedTo)) {
      toast.show(t("Select a passage inside one paragraph."));
      return null;
    }
    const blocks = textblocks(view.state.doc);
    const block = blocks.findIndex((b) => b.pos === resolvedFrom.before());
    if (block < 0) return null;
    const node = blocks[block].node;
    const scene = doc.findScene(sceneId);
    const paragraph = scene?.paragraphs[block];
    const plain = paragraph === undefined ? "" : blockText(paragraph);
    const { start, end } = trimmed(plain, offsetIn(node, from - resolvedFrom.start()), offsetIn(node, to - resolvedFrom.start()));
    return { target: { sceneId, block, start, end }, quote: plain.slice(start, end) };
  }

  function startComposing() {
    const chosen = selection();
    if (chosen) ui.composing = chosen;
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

  function react(id: string, emoji: string) {
    const by = author();
    if (by) comments.react(id, emoji, by);
  }

  /** Closing the thread goes on to the next open comment, and the page follows. */
  function closeThread(c: Comment) {
    const by = author();
    if (!by) return;
    const next = nextAfter(c);
    comments.setDone(c.id, true, by);
    afterRemoval(next);
  }

  async function removeThread(c: Comment) {
    const message = c.replies.length
      ? tn(c.replies.length, "Delete this comment and its reply?", "Delete this comment and its {n} replies?")
      : t("Delete this comment?");
    if (!(await api.confirmAction(message, t("Delete"), t("Delete")))) return;
    const next = nextAfter(c);
    comments.remove(c.id);
    afterRemoval(next);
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
  <div class="actions">
    <button class="btn" onclick={startComposing}>{t("Comment the selection")}</button>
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
      {#if !me}
        <input class="name" placeholder={t("Your name")} bind:value={ui.nameAsked} aria-label={t("Your name")} />
      {/if}
      <textarea
        rows="3"
        placeholder={t("Your comment…")}
        bind:value={draft}
        onkeydown={(e) => {
          if (e.key === "Escape") ui.composing = null;
          keyEnter(e, submitNew);
        }}
      ></textarea>
      <div class="row-actions">
        <button class="btn" onclick={() => (ui.composing = null)}>{t("Cancel")}</button>
        <button class="btn primary" disabled={!draft.trim()} onclick={submitNew}>{t("Add the comment")}</button>
      </div>
    </div>
  {/if}
</div>

{#if shown && !ui.composing}
  <div class="panel-section">
    <div class="nav-count">
      <button class="round-btn sm" title={t("Previous comment")} aria-label={t("Previous comment")} disabled={!!index && list.length < 2} onclick={() => move(-1)}>
        <Icon name="left" size={16} />
      </button>
      <div class="count" aria-live="polite">
        {#if index}<b>{index}</b> {t("of")} <b>{list.length}</b> {tn(list.length, "comment", "comments")}{:else}{t("Closed")}{/if}
      </div>
      <button class="round-btn sm" title={t("Next comment")} aria-label={t("Next comment")} disabled={!!index && list.length < 2} onclick={() => move(1)}>
        <Icon name="right" size={16} />
      </button>
    </div>
  </div>

  <div class="panel-section">
    <button class="where" title={t("Go to this passage")} onclick={() => void revealComment(shown.id)}>{where(shown)}</button>
    <div class="card" class:done={shown.done} role="presentation" onmouseenter={() => (ui.hot = shown.id)} onmouseleave={() => (ui.hot = null)}>
      <div class="quote" class:point={!shown.anchor.text && !shown.anchor.title}>« {quote(shown)} »</div>
      {@render message(shown, true)}
      {#each shown.replies as r (r.id)}
        <div class="reply">{@render message(r, false)}</div>
      {/each}
      {#if shown.done}
        <div class="closed-note">
          {shown.closed ? t("Closed by {name}, {date}", { name: shown.closed.by, date: dateLabel(shown.closed.at) }) : t("Closed")}
        </div>
      {:else}
        <div class="answer">
          <textarea
            rows="1"
            placeholder={t("Reply…")}
            value={reply[shown.id] ?? ""}
            oninput={(e) => (reply = { ...reply, [shown.id]: e.currentTarget.value })}
            onkeydown={(e) => keyEnter(e, () => sendReply(shown))}
          ></textarea>
          <button class="btn" disabled={!(reply[shown.id] ?? "").trim()} onclick={() => sendReply(shown)}>{t("Reply")}</button>
        </div>
      {/if}
    </div>
    <div class="round-actions">
      {#if shown.done}
        <button class="round-btn" title={t("Open again")} aria-label={t("Open again")} onclick={() => comments.setDone(shown.id, false, me || ui.nameAsked || "")}>
          <Icon name="undo" size={16} />
        </button>
      {:else}
        <button class="round-btn accept" title={t("Close the thread")} aria-label={t("Close the thread")} onclick={() => closeThread(shown)}>
          <Icon name="check" size={16} />
        </button>
      {/if}
      <button class="round-btn reject" title={t("Delete")} aria-label={t("Delete")} onclick={() => void removeThread(shown)}>
        <Icon name="trash" size={16} />
      </button>
    </div>
  </div>
{/if}

{#snippet message(m: Reply, root: boolean)}
  <div class="msg">
    <div class="who"><b>{m.by}</b><span class="when">{dateLabel(m.at)}{#if m.edited}&nbsp;· {t("edited")}{/if}</span></div>
    {#if editing?.id === m.id}
      <textarea rows="3" bind:value={editing.text} onkeydown={(e) => keyEnter(e, saveEdit)}></textarea>
      <div class="row-actions">
        <button class="link" onclick={() => (editing = null)}>{t("Cancel")}</button>
        <button class="link" onclick={saveEdit}>{t("Save")}</button>
      </div>
    {:else}
      <div class="body">{m.body}</div>
      <div class="react">
        {#each reactionGroups(m.reactions) as g (g.emoji)}
          <button class="chip" class:mine={g.by.includes(me)} title={g.by.join(", ")} onclick={() => react(m.id, g.emoji)}>{g.emoji}<span>{g.by.length}</span></button>
        {/each}
        {#each REACTIONS.filter((e) => !reactionGroups(m.reactions).some((g) => g.emoji === e)) as e (e)}
          <button class="chip ghost" title={t("React")} onclick={() => react(m.id, e)}>{e}</button>
        {/each}
        <span class="spacer"></span>
        <button class="link" onclick={() => (editing = { id: m.id, text: m.body })}>{t("Edit")}</button>
        {#if !root}<button class="link danger" onclick={() => void removeReply(m)}>{t("Delete")}</button>{/if}
      </div>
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
        {@render message(c, true)}
        <div class="row-actions"><button class="link danger" onclick={() => void removeThread(c)}>{t("Delete")}</button></div>
      </div>
    {/each}
  </div>
{/if}

{#if !shown && !ui.composing && !orphans.length}
  <div class="empty">
    <Icon name={comments.list.length ? "check" : "comment"} size={28} />
    <div>{comments.list.length ? t("All comments have been dealt with.") : t("No comments yet. Select a passage in the text, then “Comment the selection”.")}</div>
  </div>
{/if}

{#if comments.problems.length}
  <div class="panel-section">
    <div class="note warn">{comments.problems.join(" ")}</div>
  </div>
{/if}

<style>
  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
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
  .link.danger:hover {
    color: var(--del-text);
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
  .react {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .spacer {
    flex: 1;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 6px;
    border: 1px solid var(--border);
    border-radius: 10px;
    font-size: 12px;
    background: var(--surface);
  }
  .chip span {
    font-size: 11px;
    color: var(--muted);
  }
  .chip.mine {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .chip.ghost {
    opacity: 0.45;
    border-style: dashed;
  }
  .chip.ghost:hover {
    opacity: 1;
  }
  .answer {
    display: flex;
    gap: 6px;
    align-items: flex-end;
    margin-top: 8px;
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
    color: var(--ok);
    margin-bottom: 6px;
  }
</style>
