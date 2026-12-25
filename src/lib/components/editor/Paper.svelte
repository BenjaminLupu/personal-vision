<script lang="ts">
  import { t, tn } from "$lib/i18n";
  import { tick } from "svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import ActionIcon from "$lib/components/ActionIcon.svelte";
  import { doc, wordsOf, wordsOfScene, type Chapter } from "$lib/stores/document.svelte";
  import { settings } from "$lib/stores/settings.svelte";
  import { formatState } from "$lib/stores/formatState.svelte";
  import { textMenu } from "$lib/editor/textMenu";
  import { toast } from "$lib/stores/toast.svelte";
  import { search } from "$lib/stores/search.svelte";
  import { importWord, newProject, openProject, openProjectFromDialog } from "$lib/project/session";
  import { recent } from "$lib/stores/recent.svelte";
  import { splitPath } from "$lib/project/recent";
  import { runStructure } from "$lib/project/structure";
  import { isAsterism, isBody, isEpigraph, isRaw } from "$lib/project/scenes";
  import Icon from "$lib/components/Icon.svelte";
  import { marginClick, marginPoint, marginTitle } from "$lib/editor/marginClick";
  import { placeBookmark, placeBookmarkOnTitle } from "$lib/bookmark/place";
  import { bookmark } from "$lib/stores/bookmark.svelte";
  import TitleDot from "./TitleDot.svelte";
  import { exchange } from "$lib/stores/exchange.svelte";
  import { revise } from "$lib/stores/revise.svelte";
  import * as api from "$lib/project/api";
  import SceneEditor from "./SceneEditor.svelte";
  import ClaudeBanner from "./ClaudeBanner.svelte";
  import DirectEditBanner from "./DirectEditBanner.svelte";
  import ChangeGutter from "./ChangeGutter.svelte";
  import ChangePopover from "./ChangePopover.svelte";
  import EditableTitle from "./EditableTitle.svelte";
  import TitleProposal from "./TitleProposal.svelte";

  /** Enter in a title: the cursor goes to the start of the scene's text — or, for
   * a chapter, of its first scene. */
  /** What is shown beside the title of a chapter or of a scene, or on the frame of a raw text: its signs and/or its words, as the project
   * chooses (each is counted only when it is shown). */
  function counts(signs: () => number, words: () => number): string {
    const format = (n: number) => n.toLocaleString(settings.language === "en" ? "en-US" : "fr-FR");
    const parts: string[] = [];
    if (doc.countSigns) {
      const n = signs();
      parts.push(tn(n, "{n} character (incl. spaces)", "{n} characters (incl. spaces)", { n: format(n) }));
    }
    if (doc.countWords) {
      const n = words();
      parts.push(tn(n, "{n} word", "{n} words", { n: format(n) }));
    }
    return parts.join(" · ");
  }

  function enterText(sceneId: string | undefined) {
    if (!sceneId || !doc.findScene(sceneId)) return;
    activeEditor.focusStart(sceneId);
  }

  /** A click anywhere in the title of the project (not only on its words) puts the cursor in it:
   * at the start while it is empty — the faint invitation is not text — else where the click was,
   * or at the end when it was beside the words. */
  function titleClick(e: MouseEvent) {
    if (e.target instanceof Element && e.target.closest(".title-new")) return; // (the green title is corrected where it stands)
    const span = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(".title-text");
    if (!span) return;
    const empty = (span.textContent ?? "") === "";
    const onWords = e.target instanceof Node && span.contains(e.target);
    if (!empty && onWords) return; // the browser has put the cursor where the click was
    span.focus();
    getSelection()?.collapse(span, empty ? 0 : span.childNodes.length);
  }

  // Only mounted chapters are shown — the rest aren't "loaded" yet (GUIDE.md,
  // B2: chapter-level lazy loading).
  const mountedChapters = $derived(doc.chapters.filter((c) => c.mounted));

  // Scrolling to either end mounts the neighbouring chapter (GUIDE.md, B2).
  let editorEl: HTMLElement | undefined = $state();
  let sentinel: HTMLDivElement | undefined = $state();
  let topSentinel: HTMLDivElement | undefined = $state();

  $effect(() => {
    if (!sentinel) return;
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) doc.mountNext();
    });
    watcher.observe(sentinel);
    return () => watcher.disconnect();
  });

  /** The row of the navigation that holds the text cursor, when the cursor is on screen: the title it is in, or the scene whose text it is in.
   * Null when the cursor is not in the paper (a note, a field…), or out of sight, or in the title of the project. */
  function cursorReading(box: DOMRect): string | null {
    const sel = getSelection();
    const node = sel?.focusNode;
    const el = node instanceof Element ? node : (node?.parentElement ?? null);
    if (!sel || !el || !editorEl?.contains(el)) return null;
    const range = sel.getRangeAt(0).cloneRange();
    range.collapse(false);
    // (a collapsed range has no box at the start of an empty line: the paragraph or the title is then the place)
    const rect = range.getClientRects()[0] ?? el.closest("p, h1, h2, .title-text")?.getBoundingClientRect();
    if (!rect || rect.bottom < box.top || rect.top > box.top + editorEl.clientHeight) return null;
    const title = el.closest<HTMLElement>("h1[id], h2[id]");
    if (title) return title.id.slice(3);
    if (!el.closest(".body") || !doc.currentSceneId) return null;
    const owner = doc.chapterOf(doc.currentSceneId);
    // (the rows of a raw text and of a text without scenes are those of their chapter)
    if (owner && (owner.raw || doc.findScene(doc.currentSceneId)?.kind === "body")) return owner.id;
    return doc.currentSceneId;
  }

  // Reading position, marked in the navigation (apart from the dot of the cursor's own scene): the scene or the chapter that holds the cursor
  // while the cursor is on screen; else the last chapter title or scene title that has passed a line a third of the way down the page. So
  // the reader always sees where the page is in the novel, scrolling or not, and the cursor wins as long as it can be seen.
  let readingFrame = 0;
  function updateReading() {
    cancelAnimationFrame(readingFrame);
    readingFrame = requestAnimationFrame(() => {
      if (!editorEl || doc.navigating || doc.readingPinned) return; // a navigation sets it to its destination
      const box = editorEl.getBoundingClientRect();
      const atCursor = cursorReading(box);
      if (atCursor) {
        doc.readingId = atCursor;
        return;
      }
      const line = box.top + editorEl.clientHeight * 0.33;
      const heads = editorEl.querySelectorAll<HTMLElement>("h1[id], h2[id]");
      let found: HTMLElement | undefined;
      for (const h of heads) {
        if (h.getBoundingClientRect().top <= line) found = h;
        else break;
      }
      found ??= heads[0];
      doc.readingId = found ? found.id.slice(3) : null; // "ch-…" / "sc-…"
    });
  }
  /** The reader scrolls: the reading position is measured again. */
  function unpin() {
    if (!doc.readingPinned) return;
    doc.readingPinned = false;
    doc.readingTintedId = null;
    updateReading();
  }
  const SCROLL_KEYS = ["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", " "];

  $effect(() => {
    // the page changes when chapters are mounted or unmounted, and when a navigation ends
    void mountedChapters.length;
    void doc.navigating;
    void doc.currentSceneId; // (the cursor goes to another scene)
    void doc.currentChapterId;
    updateReading();
  });

  // the cursor moves (typing, arrows, a click): the reading position follows it
  $effect(() => {
    document.addEventListener("selectionchange", updateReading);
    return () => document.removeEventListener("selectionchange", updateReading);
  });

  // Going back: a chapter inserted above the one being read would push the
  // text down and lose the reader's place. So the heading of the first chapter
  // on screen is the anchor: once the new chapter is in, the scroll position is
  // corrected until that heading is exactly where it was.
  const LOOK_AHEAD = 600; // px above the top edge at which the previous chapter is mounted
  let loadingUp = false;

  async function loadPrevious() {
    if (loadingUp || doc.navigating || !editorEl || !doc.hasUnmountedBefore) return;
    loadingUp = true;
    try {
      const first = doc.chapters.find((c) => c.mounted);
      const anchor = first ? document.getElementById("ch-" + first.id) : null;
      const before = anchor?.getBoundingClientRect().top ?? 0;
      doc.mountPrevious();
      await tick();
      const restore = () => {
        // a navigation that started meanwhile owns the scroll position
        if (!doc.navigating && anchor && editorEl) editorEl.scrollTop += anchor.getBoundingClientRect().top - before;
      };
      restore();
      await new Promise((r) => requestAnimationFrame(r)); // the editors have laid out by now
      restore();
    } finally {
      loadingUp = false;
    }
    // short chapters: still close to the top, keep going
    if (topSentinel && editorEl && topSentinel.getBoundingClientRect().bottom > editorEl.getBoundingClientRect().top - LOOK_AHEAD) {
      void loadPrevious();
    }
  }

  // A navigation scroll has ended: the previous chapter may now be needed.
  $effect(() => {
    if (doc.navigating || !topSentinel || !editorEl) return;
    if (topSentinel.getBoundingClientRect().bottom > editorEl.getBoundingClientRect().top - LOOK_AHEAD) void loadPrevious();
  });

  $effect(() => {
    if (!topSentinel || !editorEl) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadPrevious();
      },
      { root: editorEl, rootMargin: `${LOOK_AHEAD}px 0px 0px 0px` }
    );
    watcher.observe(topSentinel);
    return () => watcher.disconnect();
  });
</script>

<main
  class="editor"
  bind:this={editorEl}
  oncontextmenu={textMenu}
  onscroll={updateReading}
  onwheel={unpin}
  ontouchmove={unpin}
  onmousedown={(e) => {
    if (e.target === editorEl) unpin();
    // in the margin of the page the cursor goes to the start or the end of the line at the height of the click
    const paper = editorEl?.querySelector<HTMLElement>(".paper");
    if (editorEl && paper && marginClick(e, editorEl, paper)) e.preventDefault();
    // (the second press of a double click in the left margin selects nothing: the double click puts the marker)
    else if (e.detail > 1 && editorEl && paper && (marginPoint(e, editorEl, paper) || marginTitle(e, editorEl, paper))) e.preventDefault();
  }}
  ondblclick={(e) => {
    // a double click in the left margin of the page: the marker "where I am" is put at the end of that line, or on the title that is at that height
    const paper = editorEl?.querySelector<HTMLElement>(".paper");
    const hit = editorEl && paper ? marginPoint(e, editorEl, paper) : null;
    if (hit) {
      e.preventDefault();
      placeBookmark(hit.view, hit.pos);
      return;
    }
    const title = editorEl && paper ? marginTitle(e, editorEl, paper) : null;
    if (title) {
      e.preventDefault();
      placeBookmarkOnTitle(title);
    }
  }}
  onkeydown={(e) => SCROLL_KEYS.includes(e.key) && unpin()}
>
  {#if !doc.project && !doc.demo}
    <div class="empty-state">
      <p class="empty-title">{t("No project open")}</p>
      <div class="empty-actions">
        <button class="btn primary" onclick={() => void newProject()}>{t("New")}</button>
        <button class="btn" onclick={() => void openProjectFromDialog()}>{t("Open")}</button>
        <button class="btn" onclick={() => void importWord()}>{t("Import")}</button>
      </div>
      <!-- the projects opened lately (BACKLOG.md, B5): the name of the folder, and where it is; the block is always there -->
      <div class="recent">
        <p class="recent-title">{t("Recent projects")}</p>
        {#each recent.paths as p (p)}
          {@const s = splitPath(p)}
          <div class="recent-row">
            <button class="recent-item" title={p} onclick={() => void openProject(p)}>
              <span class="recent-name">{s.name}</span>
              {#if s.where}<span class="recent-where">{s.where}</span>{/if}
            </button>
            <button class="recent-x" title={t("Remove from the list (the project is not deleted)")} aria-label={t("Remove from the list (the project is not deleted)")} onclick={() => recent.remove(p)}>
              <Icon name="x" size={14} />
            </button>
          </div>
        {:else}
          <p class="recent-none">{t("No recent project")}</p>
        {/each}
      </div>
    </div>
  {:else}
  <ClaudeBanner />
  <DirectEditBanner />
  <article class="paper" lang={doc.language} style:--zoom={formatState.screenZoom / 100}>
    <div class="top-sentinel" bind:this={topSentinel}></div>
    <ChangeGutter />
    <!-- the title of the project (optional), before the first chapter: shown once the first chapter is in the paper -->
    {#if doc.project && !doc.hasUnmountedBefore}
      {@const pt = exchange.titleChange("project", "")}
      <div class="project-title" class:chg-title={!!pt} data-chg={pt?.key} id="project-title" role="presentation" onclick={titleClick}>
        {#key revise.titleStamp("project", "")}<EditableTitle value={doc.projectTitle} placeholder={t("Project title")} allowEmpty readonly={exchange.locked} onchange={(v) => revise.setTitle("project", "", v)} kind="project" sceneId={doc.chapters.find((c) => !c.unloaded && c.scenes.length)?.scenes[0]?.id} onenter={() => enterText(doc.chapters.find((c) => !c.unloaded)?.scenes[0]?.id)} />{/key}{#if pt}<TitleProposal item={pt} />{/if}
      </div>
    {/if}
    {#each mountedChapters as c, ci (c.id)}
      <!-- (no rule between the epigraph of the book and the first chapter) -->
      {#if ci > 0 && !(mountedChapters[ci - 1].raw && isEpigraph(mountedChapters[ci - 1].scenes[0] ?? {})) && !mountedChapters[ci - 1].part}<hr class="chapter-break" />{/if}
      {#if c.part}
        <!-- a part (B62): a separator between chapters, "Partie 2 – Titre", and no text. As for a chapter, an empty title shows "…" (the default); here it is kept empty in
             the file, since the title of a part is optional. It has no scene, so its title is edited directly. -->
        <h1 id="ch-{c.id}" class="part-title">
          {#if bookmark.onTitle?.kind === "chapter" && bookmark.onTitle.id === c.id}<TitleDot />{/if}
          <span class="prefix">{doc.chapterLabel(c.id)}</span>{#if doc.partTitles}<span class="part-sep">&nbsp;–&nbsp;</span><EditableTitle
            value={c.name || "…"}
            readonly={exchange.locked}
            onchange={(v) => doc.setChapterName(c.id, v.trim() === "…" ? "" : v)}
            onfocus={() => doc.setCurrentChapter(c.id)}
          />{/if}
          {#if doc.partCounter && (doc.countSigns || doc.countWords)}
            <!-- the counts of the part (option of the project): its title and the chapters it groups, small and grey, not part of the title -->
            <span class="chapter-signs" contenteditable="false">{counts(() => doc.signsOfPart(c), () => doc.wordsOfPart(c))}</span>
          {/if}
        </h1>
      {:else if !doc.hideChapters && !c.raw}
      {@const tc = exchange.titleChange("chapter", c.id)}
      <h1 id="ch-{c.id}" class:chg-title={!!tc} data-chg={tc?.key}>
        {#if bookmark.onTitle?.kind === "chapter" && bookmark.onTitle.id === c.id}<TitleDot />{/if}
        {#if doc.chapterTitles || c.unnumbered}
          <span class="prefix">{doc.chapterPrefix(c.id)}</span>{#key revise.titleStamp("chapter", c.id)}<EditableTitle
            value={c.name}
            readonly={exchange.locked}
            onchange={(v) => revise.setTitle("chapter", c.id, v)}
            onfocus={() => doc.setCurrentChapter(c.id)}
            kind="chapter"
            sceneId={c.scenes[0]?.id}
            onenter={() => enterText(c.scenes[0]?.id)}
          />{/key}{#if tc}<TitleProposal item={tc} />{/if}
        {:else}
          <!-- the titles are hidden (option of the project): only the number; the titles stay in the files -->
          <span class="prefix">{doc.chapterLabel(c.id)}</span>
        {/if}
        {#if doc.chapterCounter && !c.unloaded && (doc.countSigns || doc.countWords)}
          <!-- the signs of the chapter (option of the project): small and grey, not part of the title -->
          <span class="chapter-signs" contenteditable="false">{counts(() => doc.signsOfChapter(c), () => wordsOf(c))}</span>
        {/if}
      </h1>
      {/if}
      {#each c.scenes as s (s.id)}
        {#if isAsterism(s)}
          <!-- an asterism (GUIDE.md, B6): a "*" between two scenes, with a small cross to remove it -->
          <div class="asterism" id="sc-{s.id}">
            <span class="mark">*</span>
            <button class="round-btn xs reject asterism-x" disabled={exchange.locked} title={t("Remove the asterism")} aria-label={t("Remove the asterism")} onclick={() => void runStructure({ kind: "delete", id: s.id })}>
              <ActionIcon name="trash" size={13} />
            </button>
          </div>
        {:else if isBody(s)}
          <!-- the text of a text without scenes (B61): no title and no number of a scene, the text follows the title of its chapter -->
          {#key `${s.id}:${c.rev ?? 0}:${s.rev ?? 0}:${revise.stamp(s.id)}`}
            <div class="body"><SceneEditor sceneId={s.id} blocks={revise.blocksFor(s)} /></div>
          {/key}
        {:else if isEpigraph(s)}
          <!-- an epigraph (B57): a short quotation at the head of a chapter or of the book; no title, no number; a narrow block at the right of the page,
               with a faint quotation mark beside it (it is not part of the text: it is not written in Word) -->
          <div class="epigraph" id="sc-{s.id}">
            <span class="epigraph-mark" aria-hidden="true"><Icon name="quote" size={14} /></span>
            {#key `${s.id}:${c.rev ?? 0}:${s.rev ?? 0}:${revise.stamp(s.id)}`}
              <div class="body"><SceneEditor sceneId={s.id} blocks={revise.blocksFor(s)} /></div>
            {/key}
          </div>
        {:else if isRaw(s)}
          <!-- a raw text (B27): text that is not in a chapter or a scene yet; no title, no number, only a thin dashed line around it -->
          <div class="raw-box" id="sc-{s.id}">
            <svg class="raw-frame" aria-hidden="true"><rect /></svg>
            {#if doc.sceneCounter && (doc.countSigns || doc.countWords)}
              <!-- the counts of the raw text (option of the project): on its frame, at the top on the right -->
              <span class="raw-signs" contenteditable="false">{counts(() => doc.signsOfScene(s), () => wordsOfScene(s))}</span>
            {/if}
            {#key `${s.id}:${c.rev ?? 0}:${s.rev ?? 0}:${revise.stamp(s.id)}`}
              <div class="body"><SceneEditor sceneId={s.id} blocks={revise.blocksFor(s)} /></div>
            {/key}
          </div>
        {:else}
        {@const tc = exchange.titleChange("scene", s.id)}
        <h2 id="sc-{s.id}" class:chg-title={!!tc} data-chg={tc?.key}>
          {#if bookmark.onTitle?.kind === "scene" && bookmark.onTitle.id === s.id}<TitleDot />{/if}
          <span class="scene-num">{doc.sceneNumber(s.id)}</span>{#key revise.titleStamp("scene", s.id)}<EditableTitle
            value={s.title}
            readonly={exchange.locked}
            onchange={(v) => revise.setTitle("scene", s.id, v)}
            onfocus={() => doc.setCurrentScene(s.id)}
            kind="scene"
            sceneId={s.id}
            onenter={() => enterText(s.id)}
          />{/key}{#if tc}<TitleProposal item={tc} />{/if}
          {#if doc.sceneCounter && (doc.countSigns || doc.countWords)}
            <!-- the counts of the scene (option of the project): small and grey, not part of the title -->
            <span class="chapter-signs" contenteditable="false">{counts(() => doc.signsOfScene(s), () => wordsOfScene(s))}</span>
          {/if}
        </h2>
        <!-- the key rebuilds the editor when the chapter is replaced from disk -->
        {#key `${s.id}:${c.rev ?? 0}:${s.rev ?? 0}:${revise.stamp(s.id)}`}
          <div class="body"><SceneEditor sceneId={s.id} blocks={revise.blocksFor(s)} /></div>
        {/key}
        {/if}
      {/each}
    {/each}
    <div class="fade-more" bind:this={sentinel}>
      {#if doc.hasUnmountedAfter}↓ {t("the next chapters load as you scroll")}{/if}
    </div>
  </article>
  {/if}
  <ChangePopover />
</main>

<style>
  /* the title of a chapter or of a scene that a proposal changes: the title as it is struck through, the new one after it (B37) */
  :global(h1.chg-title .title-text),
  :global(h2.chg-title .title-text),
  :global(.project-title.chg-title .title-text) {
    color: var(--del-text);
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }
  .empty-state {
    min-height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--muted);
    font-family: var(--ui-font);
    text-align: center;
  }
  .empty-title {
    margin: 0;
    font-size: 17px;
    color: var(--text);
  }
  .empty-actions {
    display: flex;
    gap: 10px;
    margin-top: 14px;
  }
  .recent {
    width: min(420px, 100%);
    margin-top: 34px;
    text-align: left;
  }
  .recent-title {
    margin: 0 0 6px;
    padding: 0 10px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }
  .recent-none {
    margin: 0;
    padding: 6px 10px;
    color: var(--faint);
    font-style: italic;
  }
  .recent-row {
    display: flex;
    align-items: center;
    border-radius: 4px;
  }
  .recent-row:hover {
    background: var(--hover);
  }
  .recent-item {
    display: flex;
    flex-direction: column;
    flex: 1;
    padding: 6px 10px;
    border-radius: 4px;
    text-align: left;
    min-width: 0;
  }
  .recent-row:hover .recent-name {
    color: var(--accent);
  }
  /* the cross that takes a project out of the list: shown when the pointer is on the line (or the cross has the focus) */
  .recent-x {
    display: grid;
    place-items: center;
    flex: none;
    width: 26px;
    height: 26px;
    margin-right: 6px;
    border-radius: var(--radius);
    color: var(--muted);
    opacity: 0;
  }
  .recent-row:hover .recent-x,
  .recent-x:focus-visible {
    opacity: 1;
  }
  .recent-x:hover {
    color: var(--text);
  }
  .recent-name {
    color: var(--text);
  }
  .recent-where {
    font-size: 11px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .editor {
    flex: 1;
    min-width: 0;
    overflow: auto;
    padding: 32px 20px 40px;
    background: var(--canvas);
  }
  .paper {
    position: relative;
    width: min(860px, 100%); /* (about 80 characters to a line: the width of a page of Word) */
    margin: 0 auto;
    background: var(--paper);
    /* (a long blank under the last text: it can be scrolled up to the top of the screen, as the end of a long document in a word processor,
       so that the cursor is not stuck at the bottom of the window; the blank is only space, there is no empty line in the text) */
    padding: 52px 68px max(160px, 75vh);
    font-family: var(--text-font);
    font-size: calc(19px * var(--zoom, 1));
    line-height: 1.6;
  }
  .project-title {
    position: relative; /* (the bubbles of its comments are placed from it) */
    text-align: center;
    font-size: calc(36px * var(--zoom, 1));
    font-weight: 700;
    line-height: 1.2;
    padding: 8px 0 36px;
    margin-bottom: 44px;
    border-bottom: 1px solid var(--border);
  }
  .raw-box {
    position: relative;
    /* the frame goes out into the margins of the sheet by as much as its padding: the text keeps the width of the other paragraphs */
    margin: 22px -6px 14px;
    padding: 6px;
  }
  /* the line is drawn, not made with a border, to choose the length of its dashes: a square frame of short dashes */
  .raw-frame {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
  .raw-frame rect {
    x: 0.5px;
    y: 0.5px;
    width: calc(100% - 1px);
    height: calc(100% - 1px);
    fill: none;
    stroke: color-mix(in srgb, var(--faint) 65%, var(--paper));
    stroke-width: 1px;
    stroke-dasharray: 4 3;
    /* a zoom gives the box a height that is not a whole number of pixels: with smoothing, the lower line falls between two rows of pixels
       and goes pale; without it, it is always one row */
    shape-rendering: crispEdges;
  }
  /* an epigraph (B57): half of the width of the text, at the right; the text keeps the size and the alignment of the other paragraphs */
  .epigraph {
    position: relative;
    width: 50%;
    margin: 6px 0 26px auto;
  }
  /* (a narrow block has no first-line indent) */
  .epigraph :global(.scene-editor .ProseMirror p) {
    text-indent: 0;
  }
  .epigraph-mark {
    position: absolute;
    left: -24px;
    top: 0.4em;
    line-height: 0;
    color: var(--faint);
    opacity: 0.75;
    pointer-events: none;
    user-select: none;
  }
  .asterism {
    position: relative;
    text-align: center;
    margin: 26px 0 16px;
    font-size: 1.4em;
    line-height: 1;
    color: var(--muted);
  }
  /* the button is one of the buttons of the actions (`round-btn xs reject`, app.css): only its place and its showing at the pointer are here */
  .asterism-x {
    position: absolute;
    left: calc(50% + 20px);
    top: 50%;
    /* centred on the asterisk itself, not on its line: the glyph sits about 0.18em above the middle of the line */
    transform: translateY(calc(-50% - 0.18em));
    font-family: var(--ui-font);
    opacity: 0;
    transition: opacity 0.12s, border-color 0.12s, color 0.12s;
  }
  .asterism:hover .asterism-x,
  .asterism-x:focus-visible {
    opacity: 1;
  }
  .asterism-x :global(svg) {
    display: block;
  }
  .chapter-signs {
    margin-left: 14px;
    font-family: var(--ui-font);
    font-size: 12px;
    font-weight: 400;
    color: var(--faint);
    white-space: nowrap;
    user-select: none;
    vertical-align: middle;
  }
  .raw-signs {
    position: absolute;
    top: -0.65em;
    right: 12px;
    padding: 0 6px;
    background: var(--paper);
    font-family: var(--ui-font);
    font-size: 12px;
    font-weight: 400;
    color: var(--faint);
    white-space: nowrap;
    user-select: none;
    line-height: 1.3;
  }
  /* a part (B62): centred and larger than a chapter, with a rule under it */
  .paper h1.part-title {
    text-align: center;
    font-size: calc(32px * var(--zoom, 1));
    margin: 12px 0 34px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--border);
  }
  /* (its counts are always on a line of their own, under the centred title) */
  .paper h1.part-title .chapter-signs {
    display: block;
    margin: 6px 0 0;
  }
  .chapter-break {
    border: 0;
    border-top: 1px solid var(--border);
    margin: 56px 0 48px;
  }
  .paper h1 {
    position: relative; /* (the bubbles of its comments are placed from it) */
    font-size: calc(26px * var(--zoom, 1));
    font-weight: 700;
    margin: 0 0 28px;
    line-height: 1.2;
  }
  .paper h2 {
    position: relative;
    font-size: 1em;
    font-weight: 400;
    color: var(--faint);
    margin: 30px 0 10px;
  }
  .scene-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.5em;
    height: 1.5em;
    padding: 0 0.25em;
    margin-right: 10px;
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--faint);
    font-size: 0.75em;
    font-family: var(--ui-font);
    vertical-align: middle;
    /* "middle" is the middle of the lowercase letters, and the title reads from its capitals and ascenders: the box rode
       too low. In em, so that it holds at every zoom (0.09em was not enough, 0.2em was a little too much). */
    position: relative;
    top: -0.15em;
  }
  .top-sentinel {
    height: 1px;
    margin-top: -1px;
  }
  .fade-more {
    text-align: center;
    color: var(--faint);
    font: 12px var(--ui-font);
    padding: 8px 0 0;
  }
</style>
