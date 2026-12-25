<script lang="ts">
  import { t, tn } from "$lib/i18n";
  import { tick } from "svelte";
  import Icon from "$lib/components/Icon.svelte";
  import { doc, type Chapter } from "$lib/stores/document.svelte";
  import { revise } from "$lib/stores/revise.svelte";
  import { bookmark } from "$lib/stores/bookmark.svelte";
  import { revealBookmark } from "$lib/bookmark/reveal";
  import { bookmarkMenu } from "$lib/bookmark/menu";
  import { contextMenu, type MenuEntry } from "$lib/stores/contextMenu.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";
  import { search } from "$lib/stores/search.svelte";
  import { exchange, lockedMessage } from "$lib/stores/exchange.svelte";
  import { rightTabs } from "$lib/stores/rightTabs.svelte";
  import { revealChange } from "$lib/exchange/reveal";
  import { counters, type CounterName } from "$lib/stores/counters.svelte";
  import { comments } from "$lib/stores/comments.svelte";
  import { commentsPanel } from "$lib/stores/commentsPanel.svelte";
  import { revealComment } from "$lib/comments/reveal";
  import { runStructure } from "$lib/project/structure";
  import { excerpt, isAsterism, isEpigraph, isRaw, isUntitled } from "$lib/project/scenes";
  import { countCalls } from "$lib/project/notes";
  import type { Op } from "$lib/project/plan";
  import { prefixFor } from "$lib/project/styles";

  // Keep the row of the reading position in view when the paper scrolls.
  $effect(() => {
    const id = doc.readingId;
    if (!id) return;
    document.querySelector(`[data-row-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
  });
  let dropTarget = $state<{ id: string; pos: "before" | "after" | "into" } | null>(null);

  /** Inserts or deletes, then takes the cursor to the new item (or, after a
   * deletion, to the neighbour — only when the cursor was in what was deleted). */
  async function structure(op: Op) {
    const cursorInside =
      op.kind === "delete" &&
      (op.id === doc.currentChapterId || op.id === doc.currentSceneId);
    const res = await runStructure(op);
    if (!res) return;
    if (op.kind !== "delete" || cursorInside) {
      // a new chapter (numbered or not, a text without scenes) is shown by its title: the page goes to the chapter, the cursor to the start of its text
      const makesChapter = op.kind === "insert-chapter" || op.kind === "insert-unnumbered" || op.kind === "insert-sceneless";
      if (res.focusId) await navigate(makesChapter ? (doc.chapterOf(res.focusId)?.id ?? res.focusId) : res.focusId);
      else if (op.kind === "delete") doc.currentSceneId = doc.currentChapterId = "";
    }
  }

  /** The title of the project: the paper goes to the top and the cursor is put in it. */
  async function goToTitle() {
    doc.navigating = true;
    try {
      const first = doc.chapters.find((c) => !c.unloaded);
      if (first) doc.mountAround(first.id); // the title is shown once the first chapter is in the paper
      await tick();
      const el = document.getElementById("project-title");
      el?.scrollIntoView({ block: "start", behavior: "instant" });
      const span = el?.querySelector<HTMLElement>(".title-text");
      span?.focus();
      if (span) getSelection()?.collapse(span, 0);
      await new Promise((resolve) => setTimeout(resolve, 100));
    } finally {
      doc.navigating = false;
    }
  }

  // Renaming is done in the navigation, on the row itself: the page does not
  // move. Enter or leaving the field keeps the new title, Escape drops it.
  let renaming = $state<string | null>(null);

  /** The blue badge of a scene: the panel of the modifications opens on its first one. */
  function openChanges(sceneId: string, e: MouseEvent) {
    e.stopPropagation();
    const first = exchange.placed.find((c) => c.place!.sceneId === sceneId);
    if (!first) return;
    exchange.select(first.key);
    rightTabs.openTab("changes");
    void revealChange(first.key);
  }

  /** The comment bubble of a scene: the tab of the comments opens on its first open comment, and the page goes there. */
  function openComments(sceneId: string, e: MouseEvent) {
    e.stopPropagation();
    const first = [...comments.list]
      .filter((c) => !c.done && comments.located.get(c.id)?.ok && (comments.located.get(c.id) as { place: { sceneId: string } }).place.sceneId === sceneId)
      .sort((a, b) => a.at.localeCompare(b.at))[0];
    if (!first) return;
    commentsPanel.select(first.id);
    rightTabs.openTab("comments");
    void revealComment(first.id);
  }

  /** While Claude works on the text nothing in the structure can be changed: the entries of a menu are greyed. */
  const frozen = (items: MenuEntry[]): MenuEntry[] => (exchange.locked ? items.map((i) => ("sep" in i ? i : { ...i, disabled: true })) : items);

  function rename(id: string) {
    if (exchange.locked) {
      toast.show(lockedMessage());
      return;
    }
    if (doc.chapters.find((c) => c.id === id)?.unloaded) {
      toast.show(t("Chapter not loaded: it cannot be renamed."));
      return;
    }
    renaming = id;
  }
  function endRename(id: string, value: string | null) {
    if (renaming !== id) return; // already ended: Enter, then the field losing focus
    renaming = null;
    if (value === null) return;
    const part = doc.chapters.find((c) => c.id === id)?.part;
    const title = value.replace(/\s+/g, " ").trim() || (part ? "" : "…"); // (the title of a part may be empty)
    if (part) doc.setChapterName(id, title);
    else if (doc.chapters.some((c) => c.id === id)) revise.setTitle("chapter", id, title);
    else revise.setTitle("scene", id, title);
  }
  /** Puts the field into edit mode with the whole title selected. */
  function startEdit(node: HTMLInputElement) {
    node.focus();
    node.select();
  }
  function renameKeys(id: string, e: KeyboardEvent) {
    e.stopPropagation(); // typing here is not a navigation shortcut
    if (e.key === "Enter") endRename(id, (e.currentTarget as HTMLInputElement).value);
    else if (e.key === "Escape") endRename(id, null);
  }

  // A click takes the paper to that chapter or scene (GUIDE.md, B1).
  // A click jumps straight to the destination (no scrolling animation: with a
  // hundred scenes it would cross pages that have nothing to do with it). The
  // flag is raised before the chapters change — that change is what would
  // trigger the loading of the previous chapter, whose scroll correction would
  // pull the page back — and lowered once the jump has settled.
  /** A click puts the text cursor at the start of the scene — or, for a chapter, of
   * its first scene. An empty chapter has no scene: no cursor. */
  async function placeCursor(id: string) {
    const chapter = doc.chapters.find((c) => c.id === id);
    const sceneId = chapter ? chapter.scenes[0]?.id : id;
    const scene = sceneId ? doc.findScene(sceneId) : undefined;
    if (!sceneId || !scene) return;
    activeEditor.focusStart(sceneId);
  }

  let navSeq = 0;
  async function navigate(id: string) {
    doc.select(id);
    const mine = ++navSeq;
    doc.navigating = true;
    try {
      const target = doc.goTo(id);
      if (!target) return;
      // the reading mark is set to the destination at once; for a chapter that is
      // its first scene, where the page will be reading once it has landed
      const chapter = doc.chapters.find((c) => c.id === id);
      doc.readingId = chapter ? (chapter.scenes[0]?.id ?? chapter.id) : id;
      doc.readingPinned = true;
      await tick();
      await placeCursor(id);
      document.getElementById(target)?.scrollIntoView({ block: "start", behavior: "instant" });
      await new Promise((resolve) => setTimeout(resolve, 100));
    } finally {
      if (mine === navSeq) doc.navigating = false;
    }
  }

  // Copy, cut and paste are in the context menu only: after a click in the
  // navigation the focus is in the text, where Ctrl+C / Ctrl+X / Ctrl+V are the
  // text's own. The paste goes after the row the menu was opened on.
  function onCopy(cut: boolean, kind: "chapter" | "scene", id: string) {
    if (doc.setClipboard(cut, kind, id) === "unloaded") toast.show(t("Chapter not loaded: it cannot be copied or cut."));
    // A successful copy/cut gets no toast — it's not a "final" action (GUIDE.md, popin de retour).
  }
  async function onPaste(targetId: string) {
    const clip = doc.clipboard;
    if (!clip) return;
    const targetChapter = doc.chapters.find((c) => c.id === targetId);
    let op: Op;
    if (clip.kind === "chapter") {
      const target = targetChapter?.id ?? doc.chapterOf(targetId)?.id;
      if (!target) return;
      op = { kind: clip.cut ? "move-chapter" : "copy-chapter", id: clip.id, target, where: "after" } as Op;
    } else if (targetChapter) {
      op = { kind: clip.cut ? "move-scene" : "copy-scene", id: clip.id, target: targetChapter.id, where: "into" } as Op;
    } else {
      op = { kind: clip.cut ? "move-scene" : "copy-scene", id: clip.id, target: targetId, where: "after" } as Op;
    }
    const res = await runStructure(op);
    if (!res) return;
    if (clip.cut) doc.clipboard = null; // pasted: it is no longer waiting
    if (res.noop) return;
    const id = res.createdId ?? clip.id;
    const chapter = doc.chapters.find((c) => c.id === id);
    const label = chapter ? doc.chapterTitle(chapter) : doc.sceneLabel(id);
    toast.show(clip.cut ? t("Moved: {label} — numbering updated.", { label }) : t("Pasted: {label} — numbering updated.", { label }));
  }

  /** A whole raw text becomes a scene or a chapter (B27): the same cut as at the cursor, with everything after it. */
  async function turnRaw(sceneId: string | undefined, into: "scene" | "chapter") {
    const scene = sceneId ? doc.findScene(sceneId) : undefined;
    if (!sceneId || !scene) return;
    activeEditor.flushAll();
    await structure({ kind: "split-raw", id: sceneId, before: [], after: doc.findScene(sceneId)?.paragraphs ?? [], into });
  }

  function chapterMenu(c: Chapter, e: MouseEvent) {
    e.preventDefault();
    doc.select(c.id);
    const items: MenuEntry[] = [
      { label: t("Insert a chapter before"), action: () => structure({ kind: "insert-chapter", target: c.id, where: "before" }) },
      { label: t("Insert a chapter after"), action: () => structure({ kind: "insert-chapter", target: c.id, where: "after" }) },
      { label: t("Insert a part before"), action: () => structure({ kind: "insert-part", target: c.id, where: "before" }) },
      { label: t("Insert a part after"), action: () => structure({ kind: "insert-part", target: c.id, where: "after" }) },
      { label: t("Insert a text without scenes before"), action: () => structure({ kind: "insert-sceneless", target: c.id, where: "before" }) },
      { label: t("Insert a text without scenes after"), action: () => structure({ kind: "insert-sceneless", target: c.id, where: "after" }) },
      { label: t("Insert an unnumbered chapter before"), action: () => structure({ kind: "insert-unnumbered", target: c.id, where: "before" }) },
      { label: t("Insert an unnumbered chapter after"), action: () => structure({ kind: "insert-unnumbered", target: c.id, where: "after" }) },
      ...(c.raw
        ? isEpigraph(c.scenes[0] ?? {})
          ? [] // (the epigraph of the book is not turned into anything)
          : [{ label: t("Turn into a chapter"), action: () => turnRaw(c.scenes[0]?.id, "chapter") }]
        : c.sceneless || c.part
          ? [] // (a text without scenes has none, and is not turned into a chapter; a part has no text at all)
          : [
            { label: t("Add a scene"), action: () => structure({ kind: "insert-scene", target: c.id, where: "end" }) },
            // a chapter becomes an unnumbered chapter (no number), and an unnumbered chapter a chapter
            c.unnumbered
              ? { label: t("Turn into a chapter"), action: () => structure({ kind: "set-unnumbered", id: c.id, on: false }) }
              : { label: t("Turn into an unnumbered chapter"), action: () => structure({ kind: "set-unnumbered", id: c.id, on: true }) }
          ]),
      { sep: true },
      { label: t("Insert a raw text before"), action: () => structure({ kind: "insert-raw-chapter", target: c.id, where: "before" }) },
      { label: t("Insert a raw text after"), action: () => structure({ kind: "insert-raw-chapter", target: c.id, where: "after" }) },
      ...(c.raw || c.sceneless || c.part ? [] : [{ label: t("Add a raw text"), action: () => structure({ kind: "insert-raw", target: c.id, where: "end" }) }]),
      { sep: true },
      ...(c.raw || c.sceneless || c.part ? [] : [{ label: t("Add an epigraph"), action: () => structure({ kind: "insert-epigraph", target: c.id }) }]),
      { label: t("Insert an epigraph before"), action: () => structure({ kind: "insert-epigraph-chapter", target: c.id, where: "before" }) },
      { sep: true },
      { label: t("Cut"), action: () => onCopy(true, "chapter", c.id) },
      { label: t("Copy"), action: () => onCopy(false, "chapter", c.id) },
      { label: t("Paste"), disabled: !doc.clipboard, action: () => onPaste(c.id) },
      { sep: true },
      { label: t("Rename"), disabled: c.part ? !doc.partTitles : (!doc.chapterTitles && !c.unnumbered) || c.raw === true, action: () => rename(c.id) },
      { sep: true },
      { label: t("Delete"), danger: true, action: () => structure({ kind: "delete", id: c.id }) }
    ];
    contextMenu.showAt(e.clientX, e.clientY, frozen(items));
  }
  function sceneMenu(sceneId: string, e: MouseEvent) {
    e.preventDefault();
    doc.select(sceneId);
    const onAsterism = isAsterism(doc.findScene(sceneId) ?? {});
    const onRaw = isRaw(doc.findScene(sceneId) ?? {});
    const onEpigraph = isEpigraph(doc.findScene(sceneId) ?? {});
    const items: MenuEntry[] = [
      { label: t("Insert a scene before"), action: () => structure({ kind: "insert-scene", target: sceneId, where: "before" }) },
      { label: t("Insert a scene after"), action: () => structure({ kind: "insert-scene", target: sceneId, where: "after" }) },
      { label: t("Insert a raw text before"), action: () => structure({ kind: "insert-raw", target: sceneId, where: "before" }) },
      { label: t("Insert a raw text after"), action: () => structure({ kind: "insert-raw", target: sceneId, where: "after" }) },
      // an asterism next to an asterism would mean nothing
      ...(onAsterism
        ? []
        : [
            { label: t("Insert an asterism before"), action: () => structure({ kind: "add-asterism", target: sceneId, where: "before" }) },
            { label: t("Insert an asterism after"), action: () => structure({ kind: "add-asterism", target: sceneId, where: "after" }) }
          ]),
      ...(onRaw
        ? [
            { sep: true } as MenuEntry,
            { label: t("Turn into a scene"), action: () => turnRaw(sceneId, "scene") },
            { label: t("Turn into a chapter"), action: () => turnRaw(sceneId, "chapter") }
          ]
        : []),
      { sep: true },
      { label: t("Cut"), action: () => onCopy(true, "scene", sceneId) },
      { label: t("Copy"), action: () => onCopy(false, "scene", sceneId) },
      { label: t("Paste"), disabled: !doc.clipboard, action: () => onPaste(sceneId) },
      { sep: true },
      { label: t("Rename"), disabled: onAsterism || onRaw || onEpigraph, action: () => rename(sceneId) },
      { sep: true },
      { label: t("Delete"), danger: true, action: () => structure({ kind: "delete", id: sceneId }) }
    ];
    contextMenu.showAt(e.clientX, e.clientY, frozen(items));
  }

  function onDragStart(kind: "chapter" | "scene", id: string, unloaded: boolean, e: DragEvent) {
    if (unloaded) {
      e.preventDefault();
      toast.show(t("Chapter not loaded: it cannot be moved."));
      return;
    }
    doc.startDrag(kind, id);
    e.dataTransfer?.setData("text/plain", id);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    doc.select(id);
  }
  function computeDropTarget(e: DragEvent): { id: string; pos: "before" | "after" | "into" } | null {
    const el = (e.target as HTMLElement)?.closest("[data-row-id]") as HTMLElement | null;
    if (!el || !doc.dragId) return null;
    const id = el.dataset.rowId!;
    const kind = el.dataset.rowKind as "chapter" | "scene";
    if (doc.dragKind === "chapter") {
      const chapterId = kind === "chapter" ? id : doc.chapterOf(id)!.id;
      if (chapterId === doc.dragId) return null;
      const groupEl = el.closest(".group") as HTMLElement;
      const b = groupEl.getBoundingClientRect();
      return { id: chapterId, pos: e.clientY < b.top + b.height / 2 ? "before" : "after" };
    }
    if (id === doc.dragId) return null;
    if (kind === "chapter") {
      const chapter = doc.chapters.find((c) => c.id === id)!;
      return chapter.unloaded || chapter.raw || chapter.sceneless || chapter.part ? null : { id, pos: "into" };
    }
    const b = el.getBoundingClientRect();
    return { id, pos: e.clientY < b.top + b.height / 2 ? "before" : "after" };
  }
  function onDragOver(e: DragEvent) {
    const t = computeDropTarget(e);
    dropTarget = t;
    if (!t) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
  }
  function onDragLeave(e: DragEvent) {
    const related = e.relatedTarget as Node | null;
    if (!(e.currentTarget as HTMLElement).contains(related)) dropTarget = null;
  }
  async function onDrop(e: DragEvent) {
    const over = dropTarget;
    dropTarget = null;
    const { dragKind, dragId } = doc;
    doc.endDrag();
    if (!over || !dragKind || !dragId) return;
    e.preventDefault();
    const op: Op =
      dragKind === "chapter"
        ? { kind: "move-chapter", id: dragId, target: over.id, where: over.pos === "before" ? "before" : "after" }
        : { kind: "move-scene", id: dragId, target: over.id, where: over.pos };
    if (!(await runStructure(op))) return;
    const label = dragKind === "chapter" ? doc.chapterTitle(doc.chapters.find((c) => c.id === dragId)!) : doc.sceneLabel(dragId);
    toast.show(t("Moved: {label} — numbering updated.", { label }));
  }
  function onDragEnd() {
    dropTarget = null;
    doc.endDrag();
  }

  function resolveTargetChapterId(): string | undefined {
    if (!doc.selectedId) return undefined;
    const c = doc.chapters.find((c) => c.id === doc.selectedId);
    if (c) return c.id;
    return doc.chapterOf(doc.selectedId)?.id;
  }
  /** A right click on the blank of the navigation (no button any more): to add a chapter, a scene or a raw text at the end, or the first
   * one of an empty project. The rows have their own menus. */
  /** The menu of the counters (the footer): which counters the navigation shows. It stays open while the choices are made. */
  function counterItems(): MenuEntry[] {
    const entry = (name: CounterName, label: string): MenuEntry => ({
      label,
      checked: counters.shown[name],
      keepOpen: true,
      action: () => {
        counters.toggle(name);
        contextMenu.items = counterItems();
      }
    });
    return [entry("notes", t("Footnotes")), entry("changes", t("Changes")), entry("comments", t("Comments")), entry("search", t("Search results"))];
  }
  function countersMenu(e: MouseEvent) {
    e.stopPropagation();
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    contextMenu.showAt(box.left, box.top, counterItems());
  }

  function addMenu(e: MouseEvent) {
    if (e.target !== e.currentTarget) return;
    if ((!doc.project && !doc.demo) || exchange.locked) return;
    e.preventDefault();
    e.stopPropagation();
    const scene: MenuEntry = {
      label: t("Scene"),
      action: () => structure({ kind: "insert-scene", target: resolveTargetChapterId() ?? doc.currentChapterId, where: "end" })
    };
    // without chapters (a short story) there is only the scene to add
    const rawText: MenuEntry = {
      label: t("Raw text"),
      action: () => {
        const selected = resolveTargetChapterId() ?? doc.currentChapterId;
        const chapter = doc.chapters.find((c) => c.id === selected);
        // a raw text next to a raw text, or in a project without chapters, goes in the chapter or after the selection
        return structure(chapter && !chapter.raw ? { kind: "insert-raw", target: chapter.id, where: "end" } : { kind: "insert-raw-chapter", target: chapter?.id ?? null, where: "after" });
      }
    };
    const items: MenuEntry[] = doc.hideChapters
      ? [scene, rawText]
      : [
          {
            label: t("Chapter"),
            action: () => structure({ kind: "insert-chapter", target: resolveTargetChapterId() ?? doc.chapters.at(-1)?.id ?? null, where: "after" })
          },
          {
            label: t("Part"),
            action: () => structure({ kind: "insert-part", target: resolveTargetChapterId() ?? doc.chapters.at(-1)?.id ?? null, where: "after" })
          },
          {
            label: t("Unnumbered chapter"),
            action: () => structure({ kind: "insert-unnumbered", target: resolveTargetChapterId() ?? doc.chapters.at(-1)?.id ?? null, where: "after" })
          },
          {
            label: t("Text without scenes"),
            action: () => structure({ kind: "insert-sceneless", target: resolveTargetChapterId() ?? doc.chapters.at(-1)?.id ?? null, where: "after" })
          },
          scene,
          rawText
        ];
    contextMenu.showAt(e.clientX, e.clientY, frozen(items));
  }
</script>

<div class="side-head">
  <span class="label">{t("Navigation")}</span>
  <!-- go to the marker "where I am" (B45), when there is one: one of the buttons of the actions (app.css) -->
  {#if bookmark.active}<button class="round-btn xs" title={t("Where I am: go to the marker")} aria-label={t("Where I am: go to the marker")} onclick={() => void revealBookmark()} oncontextmenu={bookmarkMenu}><Icon name="marker" size={13} /></button>{/if}
</div>
<div class="tree" ondragover={onDragOver} ondragleave={onDragLeave} ondrop={onDrop} oncontextmenu={addMenu} role="presentation">
  {#if doc.project}
    <!-- the title of the project (optional): not a chapter, so not a target of drag and drop -->
    <div class="row project-title" class:muted={!doc.projectTitle} title={t("Project title")} role="button" tabindex="-1" onclick={() => void goToTitle()} onkeydown={() => {}}>
      <span class="name">{doc.projectTitle || t("Project title")}</span>
    </div>
  {/if}
  {#each doc.chapters as c (c.id)}
    <div class="group" class:flat={doc.hideChapters} class:cut={doc.clipboard?.cut && doc.clipboard.kind === "chapter" && doc.clipboard.id === c.id}>
      {#if !doc.hideChapters}
      <div
        class="row chapter"
        class:current={doc.currentChapterId === c.id}
        class:reading={doc.readingId === c.id && (!doc.readingPinned || doc.readingTintedId === c.id)}
        class:muted={c.unloaded || (c.scenes.length === 0 && !c.part)}
        class:rawtext={c.raw}
        class:selected={doc.selectedId === c.id}
        class:dragging={doc.dragKind === "chapter" && doc.dragId === c.id}
        class:drop-before={dropTarget?.id === c.id && dropTarget.pos === "before"}
        class:drop-after={dropTarget?.id === c.id && dropTarget.pos === "after"}
        data-row-id={c.id}
        data-row-kind="chapter"
        draggable={renaming !== c.id && !exchange.locked}
        title={c.unloaded ? t("Online-only file: not loaded") : undefined}
        onclick={() => navigate(c.id)}
        oncontextmenu={(e) => chapterMenu(c, e)}
        ondragstart={(e) => onDragStart("chapter", c.id, c.unloaded, e)}
        ondragend={onDragEnd}
      >
        {#if renaming === c.id}
          <span class="prefix">{doc.chapterPrefix(c.id)}</span>
          <input
            class="rename"
            spellcheck="false"
            autocomplete="off"
            aria-label={t("Title of the chapter")}
            value={c.name}
            use:startEdit
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => renameKeys(c.id, e)}
            onblur={(e) => endRename(c.id, e.currentTarget.value)}
          />
        {:else}
          {#if c.raw && isEpigraph(c.scenes[0] ?? {})}<span class="epi-icon"><Icon name="quote" size={13} /></span>{/if}<span class="name">{doc.chapterTitle(c)}</span>
        {/if}
        {#if !(c.raw || c.sceneless) && bookmark.onTitle?.kind === "chapter" && bookmark.onTitle.id === c.id}<button class="bm-badge" title={t("Where I am: go to the marker")} aria-label={t("Where I am: go to the marker")} onclick={(e) => { e.stopPropagation(); void revealBookmark(); }} oncontextmenu={bookmarkMenu}><Icon name="marker" size={13} /></button>{/if}
        {#if c.raw || c.sceneless}
          {#if c.scenes.some((x) => x.id === bookmark.place?.sceneId) || (bookmark.onTitle?.kind === "chapter" && bookmark.onTitle.id === c.id)}<button class="bm-badge" title={t("Where I am: go to the marker")} aria-label={t("Where I am: go to the marker")} onclick={(e) => { e.stopPropagation(); void revealBookmark(); }} oncontextmenu={bookmarkMenu}><Icon name="marker" size={13} /></button>{/if}
          {#if counters.shown.search && search.perChapter.get(c.id)}<span class="badge">{search.perChapter.get(c.id)}</span>{/if}
          {#if c.sceneless && c.scenes[0]}
            <!-- (the badges of the one block of text of a text without scenes are on its row) -->
            {@const body = c.scenes[0]}
            {#if counters.shown.notes && countCalls(body.paragraphs)}<span class="badge notes" title={tn(countCalls(body.paragraphs), "{n} footnote", "{n} footnotes")}>{countCalls(body.paragraphs)}</span>{/if}
            {#if counters.shown.comments && comments.openIn(body.id)}<button class="badge cmt" title={tn(comments.openIn(body.id), "{n} open comment", "{n} open comments")} onclick={(e) => openComments(body.id, e)}><Icon name="comment" size={11} />{comments.openIn(body.id)}</button>{/if}
            {#if counters.shown.changes && exchange.perScene.get(body.id)}<button class="badge chg" title={t("Changes proposed by Claude")} onclick={(e) => openChanges(body.id, e)}>{exchange.perScene.get(body.id)}</button>{/if}
          {/if}
        {:else if c.unloaded}
          <Icon name="cloud-off" size={16} />
        {:else if c.scenes.length === 0 && !c.part}
          <span class="note">{c.note ?? "vide"}</span>
        {/if}
      </div>
      {/if}
      {#if c.unloaded}
        <div class="children">
          <div class="row scene"><span class="name note">{t("not loaded — load when the network is back")}</span></div>
        </div>
      {:else if c.scenes.length && !c.raw && !c.sceneless}
        <div class="children">
          {#each c.scenes as s (s.id)}
            <div
              class="row scene"
              class:asterism={isAsterism(s)}
              class:rawtext={isUntitled(s)}
              class:marked={bookmark.onScene(s.id)}
              class:current={doc.currentSceneId === s.id}
              class:reading={doc.readingId === s.id && (!doc.readingPinned || doc.readingTintedId === s.id)}
              class:selected={doc.selectedId === s.id}
              class:cut={doc.clipboard?.cut && doc.clipboard.kind === "scene" && doc.clipboard.id === s.id}
              class:dragging={doc.dragKind === "scene" && doc.dragId === s.id}
              class:drop-before={dropTarget?.id === s.id && dropTarget.pos === "before"}
              class:drop-after={dropTarget?.id === s.id && dropTarget.pos === "after"}
              class:drop-into={dropTarget?.id === c.id && dropTarget.pos === "into"}
              data-row-id={s.id}
              data-row-kind="scene"
              draggable={renaming !== s.id && !exchange.locked}
              onclick={() => navigate(s.id)}
              oncontextmenu={(e) => sceneMenu(s.id, e)}
              ondragstart={(e) => onDragStart("scene", s.id, false, e)}
              ondragend={onDragEnd}
            >
              {#if isAsterism(s)}
                <span class="name">*</span>
              {:else if isUntitled(s)}
                {#if isEpigraph(s)}<span class="epi-icon"><Icon name="quote" size={13} /></span>{/if}<span class="name">{excerpt(s.paragraphs) || (isEpigraph(s) ? t("Epigraph") : t("Raw text"))}</span>
                {#if bookmark.onScene(s.id)}<button class="bm-badge" title={t("Where I am: go to the marker")} aria-label={t("Where I am: go to the marker")} onclick={(e) => { e.stopPropagation(); void revealBookmark(); }} oncontextmenu={bookmarkMenu}><Icon name="marker" size={13} /></button>{/if}
                {#if counters.shown.notes && countCalls(s.paragraphs)}<span class="badge notes" title={tn(countCalls(s.paragraphs), "{n} footnote", "{n} footnotes")}>{countCalls(s.paragraphs)}</span>{/if}
                {#if counters.shown.search && search.perScene.get(s.id)}<span class="badge">{search.perScene.get(s.id)}</span>{/if}
                {#if counters.shown.comments && comments.openIn(s.id)}<button class="badge cmt" title={tn(comments.openIn(s.id), "{n} open comment", "{n} open comments")} onclick={(e) => openComments(s.id, e)}><Icon name="comment" size={11} />{comments.openIn(s.id)}</button>{/if}
              {:else}
              <span class="scene-num">{doc.sceneNumber(s.id)}</span>{#if renaming === s.id}
                <input
                  class="rename"
            spellcheck="false"
            autocomplete="off"
                  aria-label={t("Scene title")}
                  value={s.title}
                  use:startEdit
                  onclick={(e) => e.stopPropagation()}
                  onkeydown={(e) => renameKeys(s.id, e)}
                  onblur={(e) => endRename(s.id, e.currentTarget.value)}
                />
              {:else}
                <span class="name">{s.title}</span>
              {/if}
              {#if bookmark.onScene(s.id)}<button class="bm-badge" title={t("Where I am: go to the marker")} aria-label={t("Where I am: go to the marker")} onclick={(e) => { e.stopPropagation(); void revealBookmark(); }} oncontextmenu={bookmarkMenu}><Icon name="marker" size={13} /></button>{/if}
              {#if counters.shown.notes && countCalls(s.paragraphs)}<span class="badge notes" title={tn(countCalls(s.paragraphs), "{n} footnote", "{n} footnotes")}>{countCalls(s.paragraphs)}</span>{/if}
              {#if counters.shown.search && search.perScene.get(s.id)}<span class="badge">{search.perScene.get(s.id)}</span>{/if}
              {#if counters.shown.comments && comments.openIn(s.id)}<button class="badge cmt" title={tn(comments.openIn(s.id), "{n} open comment", "{n} open comments")} onclick={(e) => openComments(s.id, e)}><Icon name="comment" size={11} />{comments.openIn(s.id)}</button>{/if}
              {#if counters.shown.changes && exchange.perScene.get(s.id)}<button class="badge chg" title={t("Changes proposed by Claude")} onclick={(e) => openChanges(s.id, e)}>{exchange.perScene.get(s.id)}</button>{/if}
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</div>

<div class="counters-foot">
  <button class="counters-btn" aria-haspopup="true" onclick={countersMenu}>
    {t("Counters")}<span class="chev"><Icon name="down" size={14} /></span>
  </button>
</div>

<style>
  .counters-foot {
    flex: none;
    border-top: 1px solid var(--border);
    background: var(--panel);
  }
  .counters-btn {
    display: flex;
    align-items: center;
    gap: 4px; /* the chevron sits against the label; the whole bar stays the button */
    width: 100%;
    padding: 6px 12px;
    font-size: 12px;
    color: var(--muted);
  }
  .counters-btn:hover {
    color: var(--text);
    background: var(--hover);
  }
  .chev {
    display: inline-grid;
    transform: rotate(180deg); /* the menu opens upwards */
  }
  .side-head {
    display: flex;
    align-items: center;
    gap: 8px; /* the button of the marker sits against the label */
    padding: 6px 8px 6px 12px;
    border-bottom: 1px solid var(--border);
    height: 38px;
  }
  .label {
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-size: 11px;
  }
  .tree {
    overflow: auto;
    padding: 6px 6px 12px;
    flex: 1;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 6px;
    border-radius: var(--radius);
    cursor: pointer;
    user-select: none;
    position: relative;
  }
  .row:hover {
    background: var(--hover);
  }
  .row .name {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* without chapters the scenes are the first level of the list */
  .group.flat .row.scene {
    margin-left: 0;
  }
  .group.flat .row.scene.current::before {
    left: -3px;
  }
  /* an asterism between two scenes: a "*", centred, discreet */
  /* a raw text (B27): no number, the first words of its text, lighter and in italics */
  .row.rawtext .name {
    color: var(--faint);
    font-style: italic;
  }
  /* the quotation mark of an epigraph (B57), before its first words */
  .epi-icon {
    display: inline-flex;
    flex: none;
    margin-right: 5px;
    color: var(--faint);
  }
  .row.chapter.rawtext .name {
    font-weight: 400; /* a raw text between chapters is not a chapter: no chapter weight */
  }
  .row.rawtext.current .name,
  .row.rawtext.selected .name {
    color: var(--muted);
  }
  .row.scene.asterism {
    justify-content: center;
    padding-top: 0;
    padding-bottom: 0;
    margin-left: 22px;
    color: var(--muted);
  }
  .row.scene.asterism .name {
    flex: none;
    text-align: center;
    font-size: 15px;
    line-height: 1.5;
  }
  .row.project-title {
    font-weight: 700;
    margin-bottom: 2px;
  }
  .row.project-title.muted .name {
    font-weight: 400;
    font-style: italic;
  }
  .row.chapter {
    font-weight: 600;
    margin-top: 4px;
  }
  .row.chapter.current .name {
    color: var(--accent);
  }
  .row .scene-num {
    flex: none;
    min-width: 1.5em;
    height: 1.5em;
    padding: 0 0.25em;
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--faint);
    font-size: 10px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .row.scene {
    margin-left: 22px;
    font-weight: 400;
    color: var(--faint);
  }
  .row.scene:hover {
    color: var(--text);
  }
  .row.scene.current::before {
    content: "";
    z-index: 1;
    pointer-events: none;
    position: absolute;
    left: -9px;
    top: 50%;
    width: 6px;
    height: 6px;
    margin-top: -3px;
    border-radius: 50%;
    background: var(--accent);
  }
  .row.scene.current {
    color: var(--text);
  }
  .row.muted {
    color: var(--muted);
  }
  .row .prefix {
    flex: none;
    white-space: pre;
  }
  .row .rename {
    flex: 1;
    min-width: 0;
    font: inherit;
    color: var(--text);
    background: var(--paper);
    border: 1px solid var(--accent);
    border-radius: 4px;
    padding: 0 4px;
    outline: none;
  }
  .row .badge {
    background: var(--hit);
    color: var(--hit-text);
    border-radius: 10px;
    padding: 0 7px;
    font-size: 11px;
    font-weight: 600;
  }
  .row .badge.notes {
    background: var(--note-soft);
    color: var(--note-text);
  }
  .row .badge.cmt {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    background: color-mix(in srgb, var(--warn) 22%, var(--surface));
    color: var(--text);
    margin-left: 4px;
  }
  /* the marker "where I am" (B45): an arrow down onto a line, the strong blue (no change under the pointer), brown where the cursor is */
  .row .bm-badge {
    display: inline-grid;
    width: 13px;
    height: 13px;
    padding: 0;
    margin-left: 6px;
    border: none;
    background: none;
    color: var(--marker-hover);
    flex: none;
    cursor: pointer;
  }
  /* in the left margin of the list, where the brown dot of the scene that has the cursor is. The arrow takes the place of the dot: on the scene
     that has the marker, the arrow is brown while the cursor is there (and the dot is not drawn), blue otherwise */
  .row.scene .bm-badge {
    position: absolute;
    left: -15px;
    top: 50%;
    margin: -6.5px 0 0;
  }
  .group.flat .row.scene .bm-badge {
    left: -6px;
  }
  .row.scene.marked.current::before {
    display: none;
  }
  .row.scene.current .bm-badge,
  .row.chapter.current .bm-badge {
    color: var(--accent);
  }
  /* on the row of a chapter (a raw text that is a file of its own) there is no brown dot: the arrow is before the words */
  .row.chapter .bm-badge {
    order: -1;
    margin: 0 4px 0 0;
  }
  .row .badge.chg {
    background: var(--chg);
    color: var(--on-accent);
    margin-left: 4px;
  }
  .row .note {
    font-size: 11px;
    color: var(--muted);
    font-weight: 400;
    font-style: italic;
  }
  /* Where the page is being read: a tinted row and a firmer text, neutral on
     purpose — the terracotta marks the cursor, not the page. It also covers the row of
     the cursor once the reader scrolls; right after a click on a row it is not shown
     (the row is already marked: see `readingPinned`), but it is when the marker "where I am" has taken the page to a row. */
  .row.reading {
    background: var(--hover);
  }
  .row.reading .name {
    color: var(--text);
  }
  .row.chapter.current.reading .name {
    color: var(--accent);
  }
  .row.cut,
  .group.cut,
  .row.dragging {
    opacity: 0.4;
  }
  .drop-before,
  .drop-after {
    position: relative;
  }
  .drop-before::after,
  .drop-after::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    background: var(--accent);
    pointer-events: none;
  }
  .drop-before::after {
    top: -1px;
  }
  .drop-after::after {
    bottom: -1px;
  }
  .row.drop-into {
    background: var(--accent-soft);
    outline: 1px dashed var(--accent);
    outline-offset: -1px;
  }
</style>
