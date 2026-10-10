<script lang="ts">
  import { t, tn } from "$lib/i18n";
  // The comments of the project (BACKLOG.md, B32): the list of the threads, one card each, with the passage they are about, who wrote
  // them and when, their replies and reactions; a counter and arrows to go from one to the next (the page follows); the filter of the
  // open and the closed ones; folding; and, at the top, the button that comments the passage selected in the text.
  import { tick } from "svelte";
  import Icon from "$lib/components/Icon.svelte";
  import { comments } from "$lib/stores/comments.svelte";
  import { commentsPanel as ui } from "$lib/stores/commentsPanel.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { notesPane } from "$lib/stores/notesPane.svelte";
  import { settings } from "$lib/stores/settings.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { filtered, neighbour, readingOrder, type Filter } from "$lib/comments/order";
  import { REACTIONS, dateLabel, reactionGroups, type Comment, type Reply } from "$lib/comments/model";
  import { makeAnchor, makeTitleAnchor } from "$lib/comments/anchor";
  import { revealComment } from "$lib/comments/reveal";
  import { offsetIn, textblocks } from "$lib/editor/positions";
  import { blockText } from "$lib/search/engine";
  import * as api from "$lib/project/api";

  // ---- the list, in reading order
  const rank = (sceneId: string): number => {
    for (const [ci, c] of doc.chapters.entries()) {
      const si = c.scenes.findIndex((s) => s.id === sceneId);
      if (si >= 0) return ci * 100000 + si;
    }
    return Number.MAX_SAFE_INTEGER;
  };
  const ordered = $derived(readingOrder(comments.list, comments.located, rank));
  const shown = $derived(filtered(ordered.placed, ui.filter));
  const orphans = $derived(ordered.orphans);
  const openCount = $derived(ordered.placed.filter((c) => !c.done).length);
  const closedCount = $derived(ordered.placed.filter((c) => c.done).length);
  const index = $derived(ui.current ? shown.findIndex((c) => c.id === ui.current) + 1 : 0);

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
    if (a.title === "project") return doc.projectTitle || t("(no title)");
    if (a.title === "chapter") return doc.chapters.find((x) => x.filename === a.file)?.name ?? "";
    if (a.title === "scene") return a.scene.replace(/^-\d+-\s*/, "");
    return a.text || t("(at this place)");
  }

  // ---- going from one to the next
  async function go(c: Comment | null) {
    if (!c) return;
    ui.select(c.id);
    await tick();
    document.querySelector(`[data-comment="${CSS.escape(c.id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    await revealComment(c.id);
  }
  const move = (way: 1 | -1) => void go(neighbour(shown, ui.current, way));
  const nextOpen = () => {
    const open = ordered.placed.filter((c) => !c.done);
    void go(neighbour(open, ui.current, 1));
  };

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

  /** The passage selected in the text, as a place in its scene; null (and a message) when there is none that can be commented. */
  function selection(): { target: NonNullable<typeof ui.composing>["target"]; quote: string; title?: boolean } | null {
    const view = activeEditor.view;
    const sceneId = view ? activeEditor.sceneIdOf(view) : null;
    if (!view || !sceneId || activeEditor.inNote) {
      toast.show(t("Select a passage in the text of a scene first."));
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
    const start = offsetIn(node, from - resolvedFrom.start());
    const end = offsetIn(node, to - resolvedFrom.start());
    const scene = doc.findScene(sceneId);
    const paragraph = scene?.paragraphs[block];
    const text = paragraph === undefined ? "" : blockText(paragraph).slice(start, end);
    return { target: { sceneId, block, start, end }, quote: text };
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
    const anchor = c.title ? makeTitleAnchor(doc.chapters, c.target.sceneId, "scene") : makeAnchor(doc.chapters, c.target);
    if (!anchor) return;
    const id = comments.add(anchor, body, by);
    ui.composing = null;
    draft = "";
    ui.select(id);
    ui.filter = ui.filter === "closed" ? "all" : ui.filter;
  }

  /** A comment on the title of the scene where the cursor is. */
  function commentTitle() {
    const view = activeEditor.view;
    const sceneId = view ? activeEditor.sceneIdOf(view) : doc.chapters.flatMap((c) => c.scenes)[0]?.id;
    if (!sceneId) return;
    const anchor = makeTitleAnchor(doc.chapters, sceneId, "scene");
    if (!anchor) return;
    ui.composing = { target: { sceneId, block: -1, start: 0, end: 0 }, quote: "", title: true };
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

  async function removeThread(c: Comment) {
    const message = c.replies.length
      ? tn(c.replies.length, "Delete this comment and its reply?", "Delete this comment and its {n} replies?")
      : t("Delete this comment?");
    if (await api.confirmAction(message, t("Delete"), t("Delete"))) comments.remove(c.id);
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

  const FILTERS: { id: Filter; label: () => string }[] = [
    { id: "open", label: () => t("Open ones") },
    { id: "closed", label: () => t("Closed") },
    { id: "all", label: () => t("All") }
  ];
</script>

<div class="panel-section">
  <div class="panel-section-label">{t("Comments")}</div>
  <div class="actions">
    <button class="btn" onclick={startComposing}>{t("Comment the selection")}</button>
    <button class="btn" title={t("Comment the title of the scene where the cursor is")} onclick={commentTitle}>{t("Comment the title")}</button>
  </div>

  {#if ui.composing}
    <div class="card compose">
      <div class="where-line">{ui.composing.quote ? "" : t("A comment on the title of the scene")}</div>
      {#if ui.composing.quote}<div class="quote">« {ui.composing.quote} »</div>{/if}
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

{#if comments.list.length}
  <div class="panel-section">
    <div class="filters" role="group" aria-label={t("Show")}>
      {#each FILTERS as f (f.id)}
        <button class="seg" class:on={ui.filter === f.id} onclick={() => (ui.filter = f.id)}>
          {f.label()}<span class="n">{f.id === "open" ? openCount : f.id === "closed" ? closedCount : openCount + closedCount}</span>
        </button>
      {/each}
    </div>
    <div class="nav-count">
      <button class="round-btn sm" title={t("Previous comment")} aria-label={t("Previous comment")} disabled={shown.length < 2} onclick={() => move(-1)}>
        <Icon name="left" size={16} />
      </button>
      <div class="count" aria-live="polite">
        {#if index}<b>{index}</b> {t("of")} <b>{shown.length}</b>{:else}<b>{shown.length}</b> {tn(shown.length, "comment", "comments")}{/if}
      </div>
      <button class="round-btn sm" title={t("Next comment")} aria-label={t("Next comment")} disabled={shown.length < 2} onclick={() => move(1)}>
        <Icon name="right" size={16} />
      </button>
    </div>
    <div class="tools">
      <button class="link" disabled={!openCount} onclick={nextOpen}>{t("Next open one")}</button>
      <button class="link" onclick={() => ui.foldAll(shown.map((c) => c.id), true)}>{t("Fold all")}</button>
      <button class="link" onclick={() => ui.foldAll([], false)}>{t("Unfold all")}</button>
    </div>
  </div>
{/if}

{#each shown as c (c.id)}
  {@const folded = ui.isFolded(c.id)}
  <article class="thread" class:current={ui.current === c.id} class:done={c.done} data-comment={c.id}>
    <button class="where" onclick={() => void go(c)} title={t("Go to this passage")}>{where(c)}</button>
    {#if folded}
      <button class="folded" onclick={() => ui.fold(c.id, false)} title={t("Unfold")}>
        <Icon name="right" size={14} />
        <b>{c.by}</b> {c.body.split("\n")[0]}{#if c.replies.length}<span class="n">{c.replies.length}</span>{/if}
      </button>
    {:else}
      <div class="card" role="presentation" onclick={() => ui.select(c.id)}>
        <div class="quote" class:point={!c.anchor.text && !c.anchor.title}>« {quote(c)} »</div>
        {@render message(c, true)}
        {#each c.replies as r (r.id)}
          <div class="reply">{@render message(r, false)}</div>
        {/each}
        {#if c.done}
          <div class="closed-note">
            {c.closed ? t("Closed by {name}, {date}", { name: c.closed.by, date: dateLabel(c.closed.at) }) : t("Closed")}
            <button class="link" onclick={() => comments.setDone(c.id, false, me || ui.nameAsked || "")}>{t("Open again")}</button>
          </div>
        {:else}
          <div class="answer">
            <textarea
              rows="1"
              placeholder={t("Reply…")}
              value={reply[c.id] ?? ""}
              oninput={(e) => (reply = { ...reply, [c.id]: e.currentTarget.value })}
              onkeydown={(e) => keyEnter(e, () => sendReply(c))}
            ></textarea>
            <button class="btn" disabled={!(reply[c.id] ?? "").trim()} onclick={() => sendReply(c)}>{t("Reply")}</button>
          </div>
        {/if}
        <div class="row-actions">
          <button class="link" onclick={() => ui.fold(c.id, true)}>{t("Fold")}</button>
          {#if !c.done}<button class="link" onclick={() => { const by = author(); if (by) comments.setDone(c.id, true, by); }}>{t("Close the thread")}</button>{/if}
          <button class="link danger" onclick={() => void removeThread(c)}>{t("Delete")}</button>
        </div>
      </div>
    {/if}
  </article>
{/each}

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

{#if !comments.list.length && !ui.composing}
  <div class="empty">
    <Icon name="comment" size={28} />
    <div>{t("No comments yet. Select a passage in the text, then “Comment the selection”.")}</div>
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
  .filters {
    display: flex;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .seg {
    flex: 1;
    padding: 5px 4px;
    font-size: 12px;
    color: var(--muted);
    background: var(--surface);
  }
  .seg + .seg {
    border-left: 1px solid var(--border);
  }
  .seg.on {
    color: var(--accent);
    background: var(--accent-soft);
    font-weight: 600;
  }
  .n {
    margin-left: 5px;
    font-size: 11px;
    color: var(--muted);
  }
  .nav-count {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: 10px;
  }
  .count {
    color: var(--muted);
  }
  .count :global(b) {
    color: var(--text);
  }
  .tools {
    display: flex;
    justify-content: space-between;
    margin-top: 8px;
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
  .thread {
    margin-top: 10px;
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
  .thread.current > .card {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .thread.done > .card {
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
  .thread.done .quote {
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
  .folded {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    text-align: left;
    padding: 4px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    font-size: 12px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .compose {
    margin-top: 10px;
  }
  .where-line {
    font-size: 12px;
    color: var(--muted);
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
</style>
