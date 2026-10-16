// The marker "where I am" (BACKLOG.md, B45): one point in the left margin, put with a double click, which tells where to go on the
// next time and to which the project opens. It is kept in the project (`resources/bookmark.yaml`); its place is found by the words
// around it, and followed while the text is typed in by a mark of the editor (see `bookmarkMarks.ts`), like the passage of a comment.
// When the passage it is on is erased, the marker goes with it.
import * as api from "$lib/project/api";
import { doc } from "./document.svelte";
import { toast } from "./toast.svelte";
import { makeAnchor } from "$lib/comments/anchor";
import { locateAnchor, type Anchor } from "$lib/exchange/locate";
import { parseBookmark, serializeBookmark, type Bookmark } from "$lib/bookmark/format";

const RESUME = "personalvision.resume.";

class BookmarkStore {
  current = $state<Bookmark | null>(null);
  /** The project opens at the marker (kept for each project, on this computer; on by default). */
  resume = $state(true);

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
    this.written = "";
    try {
      this.resume = !path || localStorage.getItem(RESUME + path) !== "0";
    } catch {
      this.resume = true;
    }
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
    this.written = "";
    this.resume = true;
  }

  setResume(on: boolean) {
    this.resume = on;
    try {
      const path = doc.project?.path;
      if (path) localStorage.setItem(RESUME + path, on ? "1" : "0");
    } catch {
      /* it is not remembered */
    }
  }

  /** Puts the marker at a place of the text of a scene (a point: the end of a line). False when it cannot be put there. */
  put(target: { sceneId: string; block: number; offset: number }): boolean {
    const anchor = makeAnchor(doc.chapters, { sceneId: target.sceneId, block: target.block, start: target.offset, end: target.offset });
    if (!anchor) return false;
    this.current = { anchor, at: new Date().toISOString() };
    this.save();
    return true;
  }

  clear() {
    if (!this.current) return;
    this.current = null;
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
