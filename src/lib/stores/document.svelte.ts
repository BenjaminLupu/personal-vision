// Phase 1 mock document: chapters/scenes held as a single reactive source of
// truth, read directly by both the navigation tree and the paper. Numbers are
// never stored — they are always derived from array position (chapter index,
// and a running count of scenes across the whole document, per GUIDE.md's
// "compteur de scène indépendant" rule) — so there is nothing to "renumber"
// after a move, unlike the DOM-based mockup this ports from (main-screen-v46).
// Chapters come either from the demo data below (no project open) or from a
// real project folder (`loadProject`, phase 2). Structural edits are still
// in-memory only, so they are locked while a real project is open: they
// become real file operations in phase 4 (see PLAN-DEV.md).
import { DEFAULT_NUMBERING, prefixFor, type Numbering } from "$lib/project/styles";
import { plainText } from "$lib/project/inline";

export type Scene = {
  id: string;
  title: string;
  occurrences?: number;
  collapsed: boolean;
  paragraphs: string[];
};

export type Chapter = {
  id: string;
  name: string; // title without the "Chapitre N – " prefix, which is derived
  filename?: string; // the chapter's file, for a real project
  note?: string; // shown in the navigation in place of "vide" (e.g. unreadable file)
  savedText?: string; // what the file held when we last read or wrote it (to tell our own writes from external ones)
  dirty?: boolean; // edited and not written yet
  version?: number; // bumped on every edit, so a save can tell whether more typing happened while it wrote
  rev?: number; // bumped when the chapter is replaced from disk, so its editors are rebuilt
  unloaded: boolean; // OneDrive "fichier en ligne uniquement" (see GUIDE.md, D1)
  mounted: boolean; // currently loaded into the paper (see GUIDE.md, B2)
  occurrences?: number;
  scenes: Scene[];
};

let nextId = 100;
const freshId = (prefix: string) => `${prefix}${++nextId}`;

function initialChapters(): Chapter[] {
  return [
    {
      id: "c1",
      name: "L’arrivée",
      unloaded: false,
      mounted: true,
      scenes: [
        {
          id: "s1",
          title: "Le port au matin",
          collapsed: false,
          paragraphs: ["Le quai sentait le goudron et le poisson. Aldric posa son sac et chercha des yeux le bateau qui devait le mener de l’autre côté."]
        },
        {
          id: "s2",
          title: "La lettre scellée",
          collapsed: false,
          paragraphs: [
            "Il retourna longtemps l’enveloppe entre ses doigts avant de se décider à l’ouvrir, comme si le sceau de cire pouvait encore changer d’avis."
          ]
        }
      ]
    },
    {
      id: "c2",
      name: "La traversée",
      unloaded: false,
      mounted: true,
      occurrences: 5,
      scenes: [
        { id: "s3", title: "Départ à l’aube", occurrences: 2, collapsed: true, paragraphs: ["…"] },
        {
          id: "s4",
          title: "La tempête",
          occurrences: 3,
          collapsed: false,
          paragraphs: [
            "Le vent tourna avant midi. Aldric sentit la mer changer sous la coque, comme une bête qui se réveille, et il serra la barre à s’en blanchir les doigts.",
            "« Reste près du mât », cria le pilote. Les vagues montaient déjà plus haut que le pont, et la mer avalait l’horizon par pans entiers. Personne à bord n’avait jamais vu un ciel pareil, noir comme de l’encre renversée.",
            "Elle ne se calma qu’à la nuit tombée. Aldric compta les survivants dans la pénombre, puis il regarda longtemps la mer redevenue muette."
          ]
        },
        {
          id: "s5",
          title: "Le naufragé",
          collapsed: false,
          paragraphs: ["À l’aube, on repêcha un homme accroché à un morceau de mât. Il ne dit pas son nom."]
        }
      ]
    },
    { id: "c3", name: "Les hauts plateaux", unloaded: true, mounted: false, scenes: [] },
    { id: "c4", name: "Le col", unloaded: false, mounted: false, scenes: [] }
  ];
}

export type ProjectMeta = { path: string; name: string; provider: string };

/** Chapters kept mounted on each side of the one being read (GUIDE.md, B2:
 * "chapitre courant + voisins"). */
const MOUNT_RADIUS = 1;
/** A mounted chapter is only unmounted once it is farther than this from the
 * one being read. The margin keeps a click on the next chapter from removing
 * the chapter above the page (which would shift everything and, being close to
 * the top, immediately bring it back). */
const KEEP_RADIUS = MOUNT_RADIUS + 2;

export type ClipboardEntry = { cut: boolean; kind: "chapter" | "scene"; id: string };

class DocumentStore {
  chapters = $state<Chapter[]>(initialChapters());
  currentChapterId = $state("c2");
  currentSceneId = $state("s4");

  /** A click in the navigation is scrolling the page to its target: nothing else
   * may move the scroll position meanwhile (loading the previous chapter would). */
  navigating = $state(false);

  /** Where the page is being read (scroll position): a scene, or a chapter while
   * its title is at the top. Separate from the current scene/chapter, which is
   * where the text cursor is. */
  readingId = $state<string | null>(null);

  numbering = $state<Numbering>(DEFAULT_NUMBERING);
  project = $state<ProjectMeta | null>(null);

  /** Structure changes are not written to disk yet (phase 4), so they are
   * refused while a real project is open rather than silently diverging. */
  get structureLocked() {
    return this.project !== null;
  }

  /** The chapter the page is being read in, from the scroll position. */
  readingChapterId = $derived(
    this.readingId ? (this.chapters.find((c) => c.id === this.readingId)?.id ?? this.chapterOf(this.readingId)?.id ?? null) : null
  );

  /** The file shown in the title bar: the one being read — it follows the
   * scrolling — falling back to the cursor's chapter before anything is read. */
  currentFilename = $derived(
    (this.chapters.find((c) => c.id === this.readingChapterId) ?? this.chapters.find((c) => c.id === this.currentChapterId))?.filename ??
      (this.project ? this.project.name : "02-la-traversee.md")
  );

  /** Signs (spaces included) of every chapter that is loaded. */
  signCount = $derived(
    this.chapters.reduce(
      (total, c) => total + c.scenes.reduce((n, s) => n + s.paragraphs.reduce((m, p) => m + plainText(p).length, 0), 0),
      0
    )
  );

  selectedId = $state<string | null>(null);
  clipboard = $state<ClipboardEntry | null>(null);

  dragKind = $state<"chapter" | "scene" | null>(null);
  dragId = $state<string | null>(null);

  // ---- derived lookups ----
  chapterOf(sceneId: string): Chapter | undefined {
    return this.chapters.find((c) => c.scenes.some((s) => s.id === sceneId));
  }
  chapterIndex(chapterId: string): number {
    return this.chapters.findIndex((c) => c.id === chapterId);
  }
  chapterNumber(chapterId: string): number {
    return this.chapterIndex(chapterId) + 1;
  }
  sceneNumber(sceneId: string): number {
    let n = 0;
    for (const c of this.chapters) {
      for (const s of c.scenes) {
        n++;
        if (s.id === sceneId) return n;
      }
    }
    return 0;
  }
  chapterTitle(c: Chapter): string {
    return prefixFor(this.numbering.chapter, this.chapterNumber(c.id)) + c.name;
  }
  isUnloaded(chapterId: string): boolean {
    return this.chapters.find((c) => c.id === chapterId)?.unloaded ?? false;
  }

  /** Set by the save module: called after every edit of a real project. */
  onChange: (() => void) | null = null;

  // ---- editing (phase 3) ----
  /** Records an edit: the chapter must be written, and the save module is told. */
  touch(chapterId: string) {
    if (!this.project) return; // the demo data has nowhere to be saved
    const c = this.chapters.find((c) => c.id === chapterId);
    if (!c) return;
    c.dirty = true;
    c.version = (c.version ?? 0) + 1;
    this.onChange?.();
  }
  setSceneBlocks(sceneId: string, blocks: string[]) {
    const owner = this.chapterOf(sceneId);
    const scene = owner?.scenes.find((s) => s.id === sceneId);
    if (!owner || !scene) return;
    scene.paragraphs = blocks;
    this.touch(owner.id);
  }
  setSceneTitle(sceneId: string, title: string) {
    const owner = this.chapterOf(sceneId);
    const scene = owner?.scenes.find((s) => s.id === sceneId);
    if (!owner || !scene || scene.title === title) return;
    scene.title = title;
    this.touch(owner.id);
  }
  setChapterName(chapterId: string, name: string) {
    const c = this.chapters.find((c) => c.id === chapterId);
    if (!c || c.name === name) return;
    c.name = name;
    this.touch(chapterId);
  }
  /** Number of the first scene of a chapter: scenes are counted over the whole novel. */
  firstSceneNumber(chapterId: string): number {
    let n = 1;
    for (const c of this.chapters) {
      if (c.id === chapterId) break;
      n += c.scenes.length;
    }
    return n;
  }
  get dirtyChapters(): Chapter[] {
    return this.chapters.filter((c) => c.dirty);
  }
  /** Replaces a chapter's content with what the file now holds (external change). */
  replaceChapterContent(chapterId: string, name: string, scenes: Scene[], text: string) {
    const c = this.chapters.find((c) => c.id === chapterId);
    if (!c) return;
    c.name = name;
    c.scenes = scenes;
    c.savedText = text;
    c.dirty = false;
    c.rev = (c.rev ?? 0) + 1;
  }

  // ---- real project ----
  /** Replaces the demo data with a project read from disk. Selection and the
   * current position survive a reload (external change) when they still exist. */
  loadProject(meta: ProjectMeta, chapters: Chapter[], numbering: Numbering) {
    const sameProject = this.project?.path === meta.path;
    const keepChapter = sameProject && chapters.some((c) => c.id === this.currentChapterId && !c.unloaded);
    const keepScene = sameProject && chapters.some((c) => c.scenes.some((s) => s.id === this.currentSceneId));
    const keepSelection = sameProject && this.selectedId && (chapters.some((c) => c.id === this.selectedId) || chapters.some((c) => c.scenes.some((s) => s.id === this.selectedId)));
    this.project = meta;
    this.numbering = numbering;
    this.chapters = chapters;
    const first = chapters.find((c) => !c.unloaded) ?? chapters[0];
    this.currentChapterId = keepChapter ? this.currentChapterId : (first?.id ?? "");
    const current = chapters.find((c) => c.id === this.currentChapterId);
    this.currentSceneId = keepScene ? this.currentSceneId : (current?.scenes[0]?.id ?? "");
    if (!keepSelection) this.selectedId = null;
    this.clipboard = null;
    this.endDrag();
    this.mountAround(this.currentChapterId);
  }

  /** The text cursor is in this scene: it becomes the current one (and its chapter). */
  setCurrentScene(sceneId: string) {
    const owner = this.chapterOf(sceneId);
    if (!owner) return;
    this.currentChapterId = owner.id;
    this.currentSceneId = sceneId;
  }
  /** The text cursor is in a chapter title. */
  setCurrentChapter(chapterId: string) {
    const c = this.chapters.find((c) => c.id === chapterId);
    if (!c || c.unloaded) return;
    this.currentChapterId = c.id;
    this.currentSceneId = c.scenes[0]?.id ?? "";
  }

  /** Mounts the chapter and its neighbours in the paper, and unmounts the
   * chapters that are far from it (see KEEP_RADIUS). */
  mountAround(chapterId: string) {
    const idx = this.chapterIndex(chapterId);
    this.chapters.forEach((c, i) => {
      const distance = Math.abs(i - idx);
      c.mounted = !c.unloaded && (distance <= MOUNT_RADIUS || (c.mounted && distance <= KEEP_RADIUS));
    });
  }

  /** Mounts the next chapter after the last mounted one (scrolling forward). */
  mountNext(): boolean {
    let last = -1;
    this.chapters.forEach((c, i) => {
      if (c.mounted) last = i;
    });
    const next = this.chapters.findIndex((c, i) => i > last && !c.unloaded);
    if (next === -1) return false;
    this.chapters[next].mounted = true;
    return true;
  }

  /** Mounts the nearest chapter before the first mounted one (scrolling back). */
  mountPrevious(): boolean {
    const first = this.chapters.findIndex((c) => c.mounted);
    for (let i = first - 1; i >= 0; i--) {
      if (!this.chapters[i].unloaded) {
        this.chapters[i].mounted = true;
        return true;
      }
    }
    return false;
  }

  get hasUnmountedBefore(): boolean {
    const first = this.chapters.findIndex((c) => c.mounted);
    return first > 0 && this.chapters.some((c, i) => i < first && !c.unloaded);
  }

  get hasUnmountedAfter(): boolean {
    let last = -1;
    this.chapters.forEach((c, i) => {
      if (c.mounted) last = i;
    });
    return this.chapters.some((c, i) => i > last && !c.unloaded);
  }

  /** A click in the navigation takes the paper to that chapter or scene
   * (GUIDE.md, B1). Returns the element id to scroll to, or null if the
   * chapter is not available. */
  goTo(id: string): string | null {
    const chapter = this.chapters.find((c) => c.id === id);
    if (chapter) {
      if (chapter.unloaded) return null;
      this.currentChapterId = chapter.id;
      this.currentSceneId = chapter.scenes[0]?.id ?? "";
      this.mountAround(chapter.id);
      return "ch-" + chapter.id;
    }
    const owner = this.chapterOf(id);
    if (!owner) return null;
    this.currentChapterId = owner.id;
    this.currentSceneId = id;
    this.mountAround(owner.id);
    return "sc-" + id;
  }

  // ---- selection ----
  select(id: string) {
    this.selectedId = id;
  }

  // ---- copy / cut / paste (see GUIDE.md, B4) ----
  copy(cut: boolean) {
    if (!this.selectedId) return;
    const chapter = this.chapters.find((c) => c.id === this.selectedId);
    if (chapter) {
      if (chapter.unloaded) return "unloaded";
      this.clipboard = { cut, kind: "chapter", id: chapter.id };
      return;
    }
    const scene = this.findScene(this.selectedId);
    if (scene) this.clipboard = { cut, kind: "scene", id: scene.id };
  }

  findScene(id: string): Scene | undefined {
    for (const c of this.chapters) {
      const s = c.scenes.find((s) => s.id === id);
      if (s) return s;
    }
    return undefined;
  }

  /** Paste the clipboard after the current selection. Returns a short outcome
   * for the caller to turn into a toast message, or null if nothing happened. */
  paste(): { movedLabel: string; synced: boolean; cut: boolean } | "no-clip" | "no-target" | "unloaded-target" | null {
    if (!this.clipboard) return "no-clip";
    if (!this.selectedId) return "no-target";
    const { cut, kind, id } = this.clipboard;

    if (kind === "chapter") {
      const srcIdx = this.chapterIndex(id);
      const chapter = this.chapters[srcIdx];
      const targetChapterId = this.chapters.find((c) => c.id === this.selectedId)?.id ?? this.chapterOf(this.selectedId)?.id;
      const targetIdx = this.chapterIndex(targetChapterId!);
      if (cut && targetChapterId === id) {
        this.clipboard = null;
        return null;
      }
      const toInsert = cut ? chapter : cloneChapter(chapter);
      if (cut) this.chapters.splice(srcIdx, 1);
      const insertAfter = cut && srcIdx < targetIdx ? targetIdx - 1 : targetIdx;
      this.chapters.splice(insertAfter + 1, 0, toInsert);
      if (cut) this.clipboard = null;
      const synced = toInsert.id === this.currentChapterId; // reordering only shows up in the paper if it's the chapter being written in (deliberate simplification, see chat)
      this.select(toInsert.id);
      return { movedLabel: this.chapterTitle(toInsert), synced, cut };
    }

    // kind === "scene"
    const scene = this.findScene(id)!;
    const srcChapter = this.chapterOf(id)!;
    const targetChapter = this.chapters.find((c) => c.id === this.selectedId);
    const targetScene = targetChapter ? null : this.findScene(this.selectedId!);
    const destChapter = targetChapter ?? (targetScene ? this.chapterOf(targetScene.id)! : undefined);
    if (!destChapter) return "no-target";
    if (destChapter.unloaded) return "unloaded-target";

    const wasCurrent = scene.id === this.currentSceneId;
    const toInsert = cut ? scene : cloneScene(scene);
    if (cut) srcChapter.scenes = srcChapter.scenes.filter((s) => s.id !== scene.id);
    if (targetScene) {
      const idx = destChapter.scenes.findIndex((s) => s.id === targetScene.id);
      destChapter.scenes.splice(idx + 1, 0, toInsert);
    } else {
      destChapter.scenes.push(toInsert);
    }
    if (cut) this.clipboard = null;
    this.select(toInsert.id);

    let synced = false;
    if (wasCurrent) {
      this.currentChapterId = destChapter.id;
      this.currentSceneId = toInsert.id;
      destChapter.mounted = true;
      synced = true;
    } else if (destChapter.mounted || srcChapter.mounted) {
      synced = true; // appears/disappears from an already-mounted chapter, automatic
    }
    return { movedLabel: scene.title, synced, cut };
  }

  // ---- drag and drop ----
  startDrag(kind: "chapter" | "scene", id: string) {
    this.dragKind = kind;
    this.dragId = id;
  }
  endDrag() {
    this.dragKind = null;
    this.dragId = null;
  }

  /** Drop the dragged chapter/scene relative to a target row. `pos` is
   * "before"/"after" a scene or chapter, or "into" to append into a chapter. */
  drop(targetId: string, pos: "before" | "after" | "into"): { movedLabel: string; synced: boolean } | null {
    if (!this.dragKind || !this.dragId) return null;
    const kind = this.dragKind;
    const id = this.dragId;

    if (kind === "chapter") {
      const srcIdx = this.chapterIndex(id);
      const chapter = this.chapters[srcIdx];
      const targetIdx = this.chapterIndex(targetId);
      if (targetIdx === srcIdx) return null;
      this.chapters.splice(srcIdx, 1);
      let insertAt = this.chapterIndex(targetId);
      insertAt = pos === "before" ? insertAt : insertAt + 1;
      this.chapters.splice(insertAt, 0, chapter);
      const synced = chapter.id === this.currentChapterId;
      return { movedLabel: this.chapterTitle(chapter), synced };
    }

    const scene = this.findScene(id)!;
    const srcChapter = this.chapterOf(id)!;
    const wasCurrent = scene.id === this.currentSceneId;

    let destChapter: Chapter;
    let insertAt: number;
    if (pos === "into") {
      destChapter = this.chapters.find((c) => c.id === targetId)!;
      if (destChapter.unloaded) return null;
      insertAt = destChapter.scenes.length;
    } else {
      const target = this.findScene(targetId)!;
      destChapter = this.chapterOf(targetId)!;
      const idx = destChapter.scenes.findIndex((s) => s.id === target.id);
      insertAt = pos === "before" ? idx : idx + 1;
    }

    srcChapter.scenes = srcChapter.scenes.filter((s) => s.id !== scene.id);
    if (destChapter.id === srcChapter.id && insertAt > srcChapter.scenes.length) insertAt = srcChapter.scenes.length;
    destChapter.scenes.splice(insertAt, 0, scene);

    let synced = false;
    if (wasCurrent) {
      this.currentChapterId = destChapter.id;
      destChapter.mounted = true;
      synced = true;
    } else if (destChapter.mounted || srcChapter.mounted) {
      synced = true;
    }
    return { movedLabel: scene.title, synced };
  }

  // ---- structure (menu: insert chapter/scene; see B4) ----
  /** Create a brand-new scene/chapter, default title "…" (GUIDE.md, decision 84). */
  insertScene(targetId: string, where: "before" | "after" | "end", title = "…") {
    const scene: Scene = { id: freshId("s"), title, collapsed: false, paragraphs: [] };
    const chapter = this.chapters.find((c) => c.id === targetId);
    if (chapter) {
      chapter.scenes.push(scene); // "Ajouter une scène" on a chapter row: added at the end
    } else {
      const owner = this.chapterOf(targetId)!;
      const idx = owner.scenes.findIndex((s) => s.id === targetId);
      owner.scenes.splice(where === "before" ? idx : idx + 1, 0, scene);
    }
    return scene;
  }
  insertChapter(targetId: string, where: "before" | "after", name = "…") {
    const chapter: Chapter = { id: freshId("c"), name, unloaded: false, mounted: true, scenes: [] };
    const idx = this.chapterIndex(targetId);
    this.chapters.splice(where === "before" ? idx : idx + 1, 0, chapter);
    return chapter;
  }
}

function cloneChapter(c: Chapter): Chapter {
  return { ...c, id: freshId("c"), occurrences: undefined, scenes: c.scenes.map(cloneScene) };
}
function cloneScene(s: Scene): Scene {
  return { ...s, id: freshId("s"), occurrences: undefined };
}

export const doc = new DocumentStore();
