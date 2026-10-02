<script lang="ts">
  import { tick } from "svelte";
  import Icon from "$lib/components/Icon.svelte";
  import { doc, type Chapter } from "$lib/stores/document.svelte";
  import { contextMenu, type MenuEntry } from "$lib/stores/contextMenu.svelte";
  import { toast } from "$lib/stores/toast.svelte";
  import { activeEditor } from "$lib/stores/activeEditor.svelte";

  let navFocus = $state(false);

  // Keep the row of the reading position in view when the paper scrolls.
  $effect(() => {
    const id = doc.readingId;
    if (!id) return;
    document.querySelector(`[data-row-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
  });
  let dropTarget = $state<{ id: string; pos: "before" | "after" | "into" } | null>(null);

  const notYet = () => toast.show("Pas encore disponible dans cette phase.");

  // Structure changes are in-memory only for now, so a real project refuses
  // them instead of showing changes that were never written (PLAN-DEV, phase 4).
  const locked = () => {
    if (!doc.structureLocked) return false;
    toast.show("Réorganiser les fichiers arrive en phase 4 : pas encore possible sur un vrai projet.");
    return true;
  };

  // A click takes the paper to that chapter or scene (GUIDE.md, B1).
  // While a navigation moves the page, nothing else may move it: loading the
  // previous chapter would pull the scroll back. The flag is raised before the
  // chapters change (that change is what would trigger the loading) and lowered
  // when the scroll ends, as soon as the reader takes over with the wheel or the
  // touch screen, or after 4 s.
  /** A click puts the text cursor at the start of the scene — or, for a chapter, of
   * its first scene — unfolding the scene if it was folded, since a folded scene
   * has no editor to hold a cursor. An empty chapter has no scene: no cursor. */
  async function placeCursor(id: string) {
    const chapter = doc.chapters.find((c) => c.id === id);
    const sceneId = chapter ? chapter.scenes[0]?.id : id;
    const scene = sceneId ? doc.findScene(sceneId) : undefined;
    if (!sceneId || !scene) return;
    if (scene.collapsed) {
      scene.collapsed = false;
      await tick();
    }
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
      // the reading mark goes straight to the destination instead of sweeping
      // through every row the page passes on its way; for a chapter that is its
      // first scene, where the page will be reading once it has landed
      const chapter = doc.chapters.find((c) => c.id === id);
      doc.readingId = chapter ? (chapter.scenes[0]?.id ?? chapter.id) : id;
      await tick();
      await placeCursor(id);
      const editor = document.querySelector<HTMLElement>(".editor");
      const el = document.getElementById(target);
      if (!editor || !el) return;
      if (Math.abs(el.getBoundingClientRect().top - editor.getBoundingClientRect().top) <= 2) return; // already there
      const settled = new Promise<void>((resolve) => {
        const done = () => {
          editor.removeEventListener("scrollend", done);
          editor.removeEventListener("wheel", done);
          editor.removeEventListener("touchstart", done);
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(done, 4000);
        editor.addEventListener("scrollend", done);
        editor.addEventListener("wheel", done, { passive: true });
        editor.addEventListener("touchstart", done, { passive: true });
      });
      el.scrollIntoView({ block: "start" });
      await settled;
    } finally {
      if (mine === navSeq) doc.navigating = false;
    }
  }

  function onCopy(cut: boolean) {
    if (locked()) return;
    const res = doc.copy(cut);
    if (res === "unloaded") toast.show("Chapitre non chargé : impossible de le copier ou de le couper.");
    // A successful copy/cut gets no toast — it's not a "final" action (GUIDE.md, popin de retour).
  }
  function onPaste() {
    if (locked()) return;
    const res = doc.paste();
    if (res === "no-clip" || res === null) return;
    if (res === "no-target") {
      toast.show("Sélectionnez d’abord un emplacement dans la navigation.");
      return;
    }
    if (res === "unloaded-target") {
      toast.show("Chapitre non chargé : impossible d’y coller une scène.");
      return;
    }
    toast.show(
      (res.cut ? "Déplacé : " : "Collé : ") +
        res.movedLabel +
        (res.synced ? " — numérotation et feuille mises à jour." : " — numérotation mise à jour.")
    );
  }

  function chapterMenu(c: Chapter, e: MouseEvent) {
    e.preventDefault();
    doc.select(c.id);
    navFocus = true;
    const items: MenuEntry[] = [
      { label: "Insérer un chapitre avant", action: () => locked() || doc.insertChapter(c.id, "before") },
      { label: "Insérer un chapitre après", action: () => locked() || doc.insertChapter(c.id, "after") },
      { label: "Ajouter une scène", action: () => locked() || doc.insertScene(c.id, "end") },
      { sep: true },
      { label: "Couper", shortcut: "Ctrl+X", action: () => onCopy(true) },
      { label: "Copier", shortcut: "Ctrl+C", action: () => onCopy(false) },
      { label: "Coller", shortcut: "Ctrl+V", disabled: !doc.clipboard, action: onPaste },
      { sep: true },
      { label: "Renommer", action: notYet },
      { sep: true },
      { label: "Supprimer", danger: true, action: notYet }
    ];
    contextMenu.showAt(e.clientX, e.clientY, items);
  }
  function sceneMenu(sceneId: string, e: MouseEvent) {
    e.preventDefault();
    doc.select(sceneId);
    navFocus = true;
    const items: MenuEntry[] = [
      { label: "Insérer une scène avant", action: () => locked() || doc.insertScene(sceneId, "before") },
      { label: "Insérer une scène après", action: () => locked() || doc.insertScene(sceneId, "after") },
      { sep: true },
      { label: "Couper", shortcut: "Ctrl+X", action: () => onCopy(true) },
      { label: "Copier", shortcut: "Ctrl+C", action: () => onCopy(false) },
      { label: "Coller", shortcut: "Ctrl+V", disabled: !doc.clipboard, action: onPaste },
      { sep: true },
      { label: "Renommer", action: notYet },
      { sep: true },
      { label: "Supprimer", danger: true, action: notYet }
    ];
    contextMenu.showAt(e.clientX, e.clientY, items);
  }

  function onDragStart(kind: "chapter" | "scene", id: string, unloaded: boolean, e: DragEvent) {
    if (locked()) {
      e.preventDefault();
      return;
    }
    if (unloaded) {
      e.preventDefault();
      toast.show("Chapitre non chargé : impossible de le déplacer.");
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
      return chapter.unloaded ? null : { id, pos: "into" };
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
  function onDrop(e: DragEvent) {
    const t = dropTarget;
    dropTarget = null;
    if (!t) return;
    e.preventDefault();
    const res = doc.drop(t.id, t.pos);
    doc.endDrag();
    if (!res) return;
    toast.show(
      "Déplacé : " + res.movedLabel + (res.synced ? " — numérotation et feuille mises à jour." : " — numérotation mise à jour.")
    );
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
  function addMenu(e: MouseEvent) {
    e.stopPropagation();
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const items: MenuEntry[] = [
      {
        label: "Chapitre",
        shortcut: "+",
        action: () => locked() || doc.insertChapter(resolveTargetChapterId() ?? doc.chapters.at(-1)!.id, "after")
      },
      {
        label: "Scène",
        shortcut: "+",
        action: () => locked() || doc.insertScene(resolveTargetChapterId() ?? doc.currentChapterId, "end")
      }
    ];
    contextMenu.showAt(b.left, b.bottom + 4, items);
  }
</script>

<svelte:window
  onmousedown={(e) => {
    navFocus = e.target instanceof Element && !!e.target.closest(".tree");
  }}
  onkeydown={(e) => {
    if (!navFocus || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    const t = e.target;
    if (t instanceof Element && t.closest("input, textarea, select, [contenteditable]")) return;
    const k = e.key.toLowerCase();
    if (k === "c") onCopy(false);
    else if (k === "x") onCopy(true);
    else if (k === "v") onPaste();
    else return;
    e.preventDefault();
  }}
/>

<div class="side-head">
  <span class="label">Navigation</span>
</div>
<div class="tree" ondragover={onDragOver} ondragleave={onDragLeave} ondrop={onDrop}>
  {#each doc.chapters as c (c.id)}
    <div class="group" class:cut={doc.clipboard?.kind === "chapter" && doc.clipboard.id === c.id}>
      <div
        class="row chapter"
        class:current={doc.currentChapterId === c.id}
        class:reading={doc.readingId === c.id}
        class:muted={c.unloaded || c.scenes.length === 0}
        class:selected={doc.selectedId === c.id}
        class:dragging={doc.dragKind === "chapter" && doc.dragId === c.id}
        class:drop-before={dropTarget?.id === c.id && dropTarget.pos === "before"}
        class:drop-after={dropTarget?.id === c.id && dropTarget.pos === "after"}
        data-row-id={c.id}
        data-row-kind="chapter"
        draggable="true"
        title={c.unloaded ? "Fichier en ligne uniquement : non chargé" : undefined}
        onclick={() => navigate(c.id)}
        oncontextmenu={(e) => chapterMenu(c, e)}
        ondragstart={(e) => onDragStart("chapter", c.id, c.unloaded, e)}
        ondragend={onDragEnd}
      >
        <span class="name">{doc.chapterTitle(c)}</span>
        {#if c.unloaded}
          <Icon name="cloud-off" size={16} />
        {:else if c.scenes.length === 0}
          <span class="note">{c.note ?? "vide"}</span>
        {:else if c.occurrences}
          <span class="badge" title="{c.occurrences} occurrences">{c.occurrences}</span>
        {/if}
      </div>
      {#if c.unloaded}
        <div class="children">
          <div class="row scene"><span class="name note">non chargé — charger au retour du réseau</span></div>
        </div>
      {:else if c.scenes.length}
        <div class="children">
          {#each c.scenes as s (s.id)}
            <div
              class="row scene"
              class:current={doc.currentSceneId === s.id}
              class:reading={doc.readingId === s.id}
              class:selected={doc.selectedId === s.id}
              class:cut={doc.clipboard?.kind === "scene" && doc.clipboard.id === s.id}
              class:dragging={doc.dragKind === "scene" && doc.dragId === s.id}
              class:drop-before={dropTarget?.id === s.id && dropTarget.pos === "before"}
              class:drop-after={dropTarget?.id === s.id && dropTarget.pos === "after"}
              class:drop-into={dropTarget?.id === c.id && dropTarget.pos === "into"}
              data-row-id={s.id}
              data-row-kind="scene"
              draggable="true"
              onclick={() => navigate(s.id)}
              oncontextmenu={(e) => sceneMenu(s.id, e)}
              ondragstart={(e) => onDragStart("scene", s.id, false, e)}
              ondragend={onDragEnd}
            >
              <span class="scene-num">{doc.sceneNumber(s.id)}</span><span class="name">{s.title}</span>
              {#if s.occurrences}<span class="badge">{s.occurrences}</span>{/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</div>
<div class="tree-foot">
  <button class="icon-btn" title="Ajouter un chapitre ou une scène" aria-haspopup="true" onclick={addMenu}>
    <Icon name="plus" size={16} />
  </button>
</div>

<style>
  .side-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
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
  .row .badge {
    background: var(--hit);
    color: var(--hit-text);
    border-radius: 10px;
    padding: 0 7px;
    font-size: 11px;
    font-weight: 600;
  }
  .row .note {
    font-size: 11px;
    color: var(--muted);
    font-weight: 400;
    font-style: italic;
  }
  /* Where the page is being read: a tinted row and a firmer text, neutral on
     purpose — the terracotta marks the cursor, not the page. */
  .row.reading {
    background: var(--hover);
  }
  .row.reading .name {
    color: var(--text);
  }
  .row.chapter.current.reading .name {
    color: var(--accent);
  }
  .row.selected {
    background: var(--accent-soft);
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
  .tree-foot {
    border-top: 1px solid var(--border);
    padding: 6px 8px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }
</style>
