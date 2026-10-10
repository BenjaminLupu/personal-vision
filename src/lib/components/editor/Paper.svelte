<script lang="ts">
  import { t, tn } from "$lib/i18n";
  import { tick } from "svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import Icon from "$lib/components/Icon.svelte";
  import { doc } from "$lib/stores/document.svelte";
  import { settings } from "$lib/stores/settings.svelte";
  import { formatState } from "$lib/stores/formatState.svelte";
  import { contextMenu, type MenuEntry } from "$lib/stores/contextMenu.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { search } from "$lib/stores/search.svelte";
  import { importWord, newProject, openProject, openProjectFromDialog } from "$lib/project/session";
  import { recent } from "$lib/stores/recent.svelte";
  import { splitPath } from "$lib/project/recent";
  import { runStructure } from "$lib/project/structure";
  import { isAsterism, isRaw } from "$lib/project/scenes";
  import { marginClick } from "$lib/editor/marginClick";
  import { exchange } from "$lib/stores/exchange.svelte";
  import * as api from "$lib/project/api";
  import SceneEditor from "./SceneEditor.svelte";
  import ClaudeBanner from "./ClaudeBanner.svelte";
  import DirectEditBanner from "./DirectEditBanner.svelte";
  import ChangeGutter from "./ChangeGutter.svelte";
  import ChangePopover from "./ChangePopover.svelte";
  import EditableTitle from "./EditableTitle.svelte";

  // Right click on the text: Couper, Copier and Coller act on the selection of the editor under the pointer,
  // through the system clipboard (the keyboard shortcuts keep working as before). Elsewhere in the page (a
  // title, the margin) only Rechercher is offered. While Claude works on the text nothing can be cut or pasted.
  async function copyOut(cut: boolean) {
    const text = activeEditor.selectionText();
    if (!text) return;
    try {
      await api.clipboardWrite(text);
      if (cut) activeEditor.cut();
    } catch (e) {
      toast.show(t("Clipboard not available — {error}", { error: api.describeError(e) }));
    }
  }
  async function pasteIn() {
    try {
      const text = await api.clipboardRead();
      if (!text) toast.show(t("The clipboard is empty."));
      else activeEditor.paste(text);
    } catch (e) {
      toast.show(t("Clipboard not available — {error}", { error: api.describeError(e) }));
    }
  }
  function textMenu(e: MouseEvent) {
    e.preventDefault();
    const find: MenuEntry = { label: t("Find"), shortcut: "Ctrl+F", action: () => search.open() };
    const inText = e.target instanceof Element && e.target.closest(".ProseMirror");
    if (!inText) {
      contextMenu.showAt(e.clientX, e.clientY, [find]);
      return;
    }
    // the selection of the editor that was clicked (its focus has just made it the active one)
    const mine = !!activeEditor.view && activeEditor.view.dom.contains(e.target as Node);
    const selected = mine && activeEditor.hasSelection;
    const items: MenuEntry[] = [
      { label: t("Cut"), shortcut: "Ctrl+X", disabled: !selected || exchange.locked, action: () => void copyOut(true) },
      { label: t("Copy"), shortcut: "Ctrl+C", disabled: !selected, action: () => void copyOut(false) },
      { label: t("Paste"), shortcut: "Ctrl+V", disabled: !mine || exchange.locked, action: () => void pasteIn() },
      { sep: true },
      find
    ];
    contextMenu.showAt(e.clientX, e.clientY, items);
  }

  /** Enter in a title: the cursor goes to the start of the scene's text — or, for
   * a chapter, of its first scene. */
  function enterText(sceneId: string | undefined) {
    if (!sceneId || !doc.findScene(sceneId)) return;
    activeEditor.focusStart(sceneId);
  }

  /** A click anywhere in the title of the project (not only on its words) puts the cursor in it:
   * at the start while it is empty — the faint invitation is not text — else where the click was,
   * or at the end when it was beside the words. */
  function titleClick(e: MouseEvent) {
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

  // Reading position: the last chapter title or scene title that has passed a
  // line a third of the way down the page. The navigation marks it, apart from
  // the cursor's own position (terracotta), so the reader always sees where
  // the page is in the novel, scrolling or not.
  let readingFrame = 0;
  function updateReading() {
    cancelAnimationFrame(readingFrame);
    readingFrame = requestAnimationFrame(() => {
      if (!editorEl || doc.navigating || doc.readingPinned) return; // a navigation sets it to its destination
      const box = editorEl.getBoundingClientRect();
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
    updateReading();
  }
  const SCROLL_KEYS = ["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", " "];

  $effect(() => {
    // the page changes when chapters are mounted or unmounted, and when a navigation ends
    void mountedChapters.length;
    void doc.navigating;
    updateReading();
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
      {#if recent.paths.length}
        <!-- the projects opened lately (BACKLOG.md, B5): the name of the folder, and where it is -->
        <div class="recent">
          <p class="recent-title">{t("Recent projects")}</p>
          {#each recent.paths as p (p)}
            {@const s = splitPath(p)}
            <button class="recent-item" title={p} onclick={() => void openProject(p)}>
              <span class="recent-name">{s.name}</span>
              {#if s.where}<span class="recent-where">{s.where}</span>{/if}
            </button>
          {/each}
        </div>
      {/if}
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
        <EditableTitle value={doc.projectTitle} placeholder={t("Project title")} allowEmpty readonly={exchange.locked} onchange={(v) => doc.setProjectTitle(v.trim())} kind="project" sceneId={doc.chapters.find((c) => !c.unloaded && c.scenes.length)?.scenes[0]?.id} onenter={() => enterText(doc.chapters.find((c) => !c.unloaded)?.scenes[0]?.id)} />{#if pt}<span class="chg-ins title-new">{pt.change.after}</span>{/if}
      </div>
    {/if}
    {#each mountedChapters as c, ci (c.id)}
      {#if ci > 0}<hr class="chapter-break" />{/if}
      {#if !doc.hideChapters && !c.raw}
      {@const tc = exchange.titleChange("chapter", c.id)}
      <h1 id="ch-{c.id}" class:chg-title={!!tc} data-chg={tc?.key}>
        {#if doc.chapterTitles}
          <span class="prefix">{doc.chapterPrefix(c.id)}</span><EditableTitle
            value={c.name}
            readonly={exchange.locked}
            onchange={(v) => doc.setChapterName(c.id, v)}
            onfocus={() => doc.setCurrentChapter(c.id)}
            kind="chapter"
            sceneId={c.scenes[0]?.id}
            onenter={() => enterText(c.scenes[0]?.id)}
          />{#if tc}<span class="chg-ins title-new">{tc.change.after}</span>{/if}
        {:else}
          <!-- the titles are hidden (option of the project): only the number; the titles stay in the files -->
          <span class="prefix">{doc.chapterLabel(c.id)}</span>
        {/if}
        {#if doc.chapterCounter && !c.unloaded}
          <!-- the signs of the chapter (option of the project): small and grey, not part of the title -->
          <span class="chapter-signs" contenteditable="false">{tn(doc.signsOfChapter(c), "{n} character (incl. spaces)", "{n} characters (incl. spaces)", { n: doc.signsOfChapter(c).toLocaleString(settings.language === "en" ? "en-US" : "fr-FR") })}</span>
        {/if}
      </h1>
      {/if}
      {#each c.scenes as s (s.id)}
        {#if isAsterism(s)}
          <!-- an asterism (GUIDE.md, B6): a "*" between two scenes, with a small cross to remove it -->
          <div class="asterism" id="sc-{s.id}">
            <span class="mark">*</span>
            <button class="asterism-x" disabled={exchange.locked} title={t("Remove the asterism")} aria-label={t("Remove the asterism")} onclick={() => void runStructure({ kind: "delete", id: s.id })}>
              <Icon name="x" size={14} />
            </button>
          </div>
        {:else if isRaw(s)}
          <!-- a raw text (B27): text that is not in a chapter or a scene yet; no title, no number, only a thin rounded line around it -->
          <div class="raw-box" id="sc-{s.id}">
            <svg class="raw-frame" aria-hidden="true"><rect /></svg>
            {#key `${s.id}:${c.rev ?? 0}:${s.rev ?? 0}`}
              <div class="body"><SceneEditor sceneId={s.id} blocks={s.paragraphs} /></div>
            {/key}
          </div>
        {:else}
        {@const tc = exchange.titleChange("scene", s.id)}
        <h2 id="sc-{s.id}" class:chg-title={!!tc} data-chg={tc?.key}>
          <span class="scene-num">{doc.sceneNumber(s.id)}</span><EditableTitle
            value={s.title}
            readonly={exchange.locked}
            onchange={(v) => doc.setSceneTitle(s.id, v)}
            onfocus={() => doc.setCurrentScene(s.id)}
            kind="scene"
            sceneId={s.id}
            onenter={() => enterText(s.id)}
          />{#if tc}<span class="chg-ins title-new">{tc.change.after}</span>{/if}
        </h2>
        <!-- the key rebuilds the editor when the chapter is replaced from disk -->
        {#key `${s.id}:${c.rev ?? 0}:${s.rev ?? 0}`}
          <div class="body"><SceneEditor sceneId={s.id} blocks={s.paragraphs} /></div>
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
  .title-new {
    color: var(--ins-text);
    margin-left: 0.45em;
    font-weight: inherit;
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
  .recent-item {
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: 6px 10px;
    border-radius: 4px;
    text-align: left;
    min-width: 0;
  }
  .recent-item:hover {
    background: var(--hover);
  }
  .recent-item:hover .recent-name {
    color: var(--accent);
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
    width: min(740px, 100%);
    margin: 0 auto;
    background: var(--paper);
    padding: 52px 68px 160px;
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
    margin: 22px 0 14px;
    padding: 14px 18px 2px;
  }
  /* the line is drawn, not made with a border, to choose the length of its dashes: a rounded frame of long dashes */
  .raw-frame {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .raw-frame rect {
    x: 0.5px;
    y: 0.5px;
    width: calc(100% - 1px);
    height: calc(100% - 1px);
    rx: 12px;
    ry: 12px;
    fill: none;
    stroke: color-mix(in srgb, var(--faint) 65%, var(--paper));
    stroke-width: 1px;
    stroke-dasharray: 10 6;
  }
  .asterism {
    position: relative;
    text-align: center;
    margin: 26px 0 16px;
    font-size: 1.4em;
    line-height: 1;
    color: var(--muted);
  }
  .asterism-x {
    position: absolute;
    left: calc(50% + 20px);
    top: 50%;
    /* centred on the asterisk itself, not on its line: the glyph sits about 0.18em above the middle of the line */
    transform: translateY(calc(-50% - 0.18em));
    width: 22px;
    height: 22px;
    padding: 0; /* the default padding of a button is wider than the icon's room: it pushed the cross aside */
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: var(--faint);
    font-family: var(--ui-font);
    opacity: 0;
    transition: opacity 0.12s;
  }
  .asterism:hover .asterism-x,
  .asterism-x:focus-visible {
    opacity: 1;
  }
  .asterism-x :global(svg) {
    display: block;
  }
  .asterism-x:hover {
    background: #c42b1c;
    color: #fff;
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
