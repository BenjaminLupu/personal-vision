// The marker "where I am" (BACKLOG.md, B45): one point in the left margin, put with a double click, which tells where to go on the
// next time and to which the project opens. It is kept in the project (`resources/bookmark.yaml`); its place is found by the words
// around it, and followed while the text is typed in by a mark of the editor (see `bookmarkMarks.ts`), like the passage of a comment.
// When the passage it is on is erased, the marker goes with it.
import { untrack } from "svelte";
import * as api from "$lib/project/api";
import { doc } from "./document.svelte";
import { toast } from "./toast.svelte";
import { makeAnchor } from "$lib/comments/anchor";
import { findChapter, findScene, locateAnchor, sceneLabelOf, type Anchor } from "$lib/exchange/locate";
import { parseBookmark, serializeBookmark, type Bookmark } from "$lib/bookmark/format";

/** The marker on a title: of a scene (its id) or of a chapter, which may be a part (the id of the chapter). */
export type TitleSpot = { kind: "scene" | "chapter"; id: string };

class BookmarkStore {
  current = $state<Bookmark | null>(null);
  /** The title that the marker is on, as long as it is there: it follows the title through a rename (the anchor is made again from it). */
  private bound = $state.raw<TitleSpot | null>(null);

  constructor() {
    // the anchor of a marker on a title is made again when the file or the number of the scene changes (a title renamed, a chapter moved)
    $effect.root(() => {
      $effect(() => this.resync());
    });
  }

  /** The anchor of a marker on a title is made again from the title (it was renamed, or its chapter moved); read in an effect, which follows the names. */
  resync() {
    const at = this.onTitle;
    if (!at) return;
    const anchor = this.titleAnchor(at);
    untrack(() => {
      if (!this.bound || this.bound.kind !== at.kind || this.bound.id !== at.id) this.bound = at;
      if (anchor && this.current && !sameAnchor(this.current.anchor, anchor)) {
        this.current = { anchor, at: this.current.at };
        this.save();
      }
    });
  }

  /** The title that the marker is on, or null (the marker is in the text, or there is none, or its title is not found any more). */
  onTitle = $derived.by((): TitleSpot | null => {
    const a = this.current?.anchor;
    if (!a || (a.title !== "scene" && a.title !== "chapter")) return null;
    const b = this.bound;
    if (b && b.kind === a.title && (b.kind === "scene" ? !!doc.findScene(b.id) : doc.chapters.some((c) => c.id === b.id))) return b;
    if (a.title === "scene") {
      const found = findScene(doc.chapters, { file: a.file, scene: a.scene, by: "comment" });
      return "scene" in found ? { kind: "scene", id: found.scene.id } : null;
    }
    const found = findChapter(doc.chapters, a.file);
    return "chapter" in found ? { kind: "chapter", id: (found.chapter as { id: string }).id } : null;
  });

  /** The anchor of the marker on a title, as the files name it now. */
  private titleAnchor(at: TitleSpot): Anchor | null {
    if (at.kind === "scene") {
      const named = sceneLabelOf(doc.chapters, at.id);
      return named ? { file: named.file, scene: named.label, aroundBefore: "", text: "", aroundAfter: "", title: "scene" } : null;
    }
    const chapter = doc.chapters.find((c) => c.id === at.id);
    return chapter?.filename ? { file: chapter.filename, scene: "", aroundBefore: "", text: "", aroundAfter: "", title: "chapter" } : null;
  }

  /** There is a marker that can be gone to: in the text, or on a title. */
  get active(): boolean {
    return !!this.place || !!this.onTitle;
  }
  /** The marker is on this scene: in its text, or on its title. */
  onScene(sceneId: string): boolean {
    return this.place?.sceneId === sceneId || (this.onTitle?.kind === "scene" && this.onTitle.id === sceneId);
  }

  /** Puts the marker on the title of a scene or of a chapter (a part is one). False when it cannot be put there. */
  putTitle(spot: TitleSpot): boolean {
    const anchor = this.titleAnchor(spot);
    if (!anchor) return false;
    this.bound = spot;
    this.current = { anchor, at: new Date().toISOString() };
    this.save();
    return true;
  }
  /** The text last written or read: what we write ourselves is not read again. */
  private written = "";
  private chain: Promise<void> = Promise.resolve();

  /** Where the marker is now, or why it is not found any more. */
  located = $derived.by(() => (this.current ? locateAnchor(doc.chapters, this.current.anchor, doc.projectTitle) : null));

  /** The place of the marker in the text of a scene: the paragraph, and the offset in its text. */
  get place(): { sceneId: string; block: number; offset: number } | null {
    const found = this.located;
    if (!found?.ok) return null;
    const p = found.place;
    if (p.title || p.note !== undefined || p.block < 0) return null;
    return { sceneId: p.sceneId, block: p.block, offset: p.start };
  }

  /** What the editor of a scene has to show: where the marker is in it, or null. */
  wantedIn(sceneId: string): { block: number; offset: number } | null {
    const p = this.place;
    return p && p.sceneId === sceneId ? { block: p.block, offset: p.offset } : null;
  }

  async load(path: string | undefined) {
    this.current = null;
    this.bound = null;
    this.written = "";
    if (!api.inTauri() || !doc.project) return;
    try {
      const text = await api.readBookmark();
      this.current = parseBookmark(text);
      this.written = text ?? "";
    } catch {
      /* no marker */
    }
  }

  reset() {
    this.current = null;
    this.bound = null;
    this.written = "";
  }

  /** Puts the marker at a place of the text of a scene (a point: the end of a line). False when it cannot be put there. */
  put(target: { sceneId: string; block: number; offset: number }): boolean {
    const anchor = makeAnchor(doc.chapters, { sceneId: target.sceneId, block: target.block, start: target.offset, end: target.offset });
    if (!anchor) return false;
    this.bound = null;
    this.current = { anchor, at: new Date().toISOString() };
    this.save();
    return true;
  }

  clear() {
    if (!this.current) return;
    this.current = null;
    this.bound = null;
    this.save();
  }

  /**
   * What the editor of a scene says about the marker once its text is in the document: where its mark is now (null: it is gone, with the
   * passage it was on). The place is made again from there; when the mark is gone the marker is gone. Says whether the editor holds it.
   */
  follow(sceneId: string, at: { block: number; offset: number } | null, held: boolean): boolean {
    if (!at) {
      if (held && this.current) this.clear();
      return false;
    }
    const anchor = makeAnchor(doc.chapters, { sceneId, block: at.block, start: at.offset, end: at.offset });
    if (!anchor) return true;
    if (!this.current) {
      // the passage came back (undone): the marker with it
      this.current = { anchor, at: new Date().toISOString() };
      this.save();
    } else if (!sameAnchor(this.current.anchor, anchor)) {
      this.current = { anchor, at: this.current.at };
      this.save();
    }
    return true;
  }

  private save() {
    const text = this.current ? serializeBookmark(this.current) : this.written ? serializeBookmark(null) : "";
    if (text === this.written) return;
    this.written = text;
    if (!api.inTauri() || !doc.project || !text) return;
    this.chain = this.chain.then(() => api.writeBookmark(text)).catch((e) => toast.show(api.describeError(e)));
  }

  /** Waits for what is being written (before the window closes). */
  flush(): Promise<void> {
    return this.chain;
  }
}

const sameAnchor = (a: Anchor, b: Anchor) => a.file === b.file && a.scene === b.scene && a.aroundBefore === b.aroundBefore && a.aroundAfter === b.aroundAfter && a.paragraph === b.paragraph;

export const bookmark = new BookmarkStore();
