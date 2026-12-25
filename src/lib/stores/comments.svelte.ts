// The comments of the project (BACKLOG.md, B32): what `resources/comments.yaml` holds, where each one is now, and what the author does
// with them (add, answer, change, close, delete, react). A comment finds its passage by the words around it; when they are gone, it is an
// orphan, listed apart and never lost. Every change is written at once (atomically, one after the other).
import * as api from "$lib/project/api";
import { toast } from "./toast.svelte";
import { doc } from "./document.svelte";
import { blockText } from "$lib/search/engine";
import { locateAnchor, type Located } from "$lib/exchange/locate";
import { newCommentId, idsOf, type Anchor, type Comment, type Reply } from "$lib/comments/model";
import { parseComments, serializeComments } from "$lib/comments/format";
import { makeAnchor, makeTitleAnchor, trimSpan, type Span, type TitleKind } from "$lib/comments/anchor";
import { followRange, type Replacement } from "$lib/comments/follow";
import type { MarkRange } from "$lib/editor/commentMarks";
import type { ImportedComment } from "$lib/import/comments";

class CommentsStore {
  list = $state<Comment[]>([]);
  /** What was left out of the file, in lines (a comment that could not be read). */
  problems = $state<string[]>([]);

  /** The text last written or read: what we write ourselves is not read again. */
  private written = "";
  /**
   * The comments that went with a passage that was erased (or a scene that was deleted), kept for the session: undoing the erasure
   * brings the marks back, and the comment with them. Never written to the file.
   */
  private trash = new Map<string, Comment>();
  private chain: Promise<void> = Promise.resolve();
  /** The comments of the open project were read: until then, nothing is added by itself (it would be written over the file). */
  ready = false;
  /** The last write of the file failed. */
  private writeFailed = false;

  /** Where each comment is now (by its id): its place in the scene, or why it is not found any more. */
  located = $derived.by((): Map<string, Located> => {
    const out = new Map<string, Located>();
    for (const c of this.list) out.set(c.id, locateAnchor(doc.chapters, c.anchor, doc.projectTitle));
    return out;
  });

  /** The comments whose passage is gone. */
  get orphans(): Comment[] {
    return this.list.filter((c) => !this.located.get(c.id)?.ok);
  }

  /** The comments of a scene that are open (the number the navigation shows). */
  openIn(sceneId: string): number {
    let n = 0;
    for (const c of this.list) {
      const found = this.located.get(c.id);
      if (!c.done && found?.ok && found.place.sceneId === sceneId) n++;
    }
    return n;
  }

  get(id: string): Comment | undefined {
    return this.list.find((c) => c.id === id);
  }

  // ---- reading

  private apply(text: string | null) {
    const read = parseComments(text);
    this.list = read.comments;
    this.problems = read.problems;
    this.written = text ?? "";
  }

  async load() {
    if (!api.inTauri() || !doc.project) return;
    try {
      this.apply(await api.readComments());
      this.ready = true;
    } catch {
      this.apply(null);
    }
  }

  /** The file changed outside the application (a synchronisation, another editor): it is read again, unless it is what we wrote. */
  async reload() {
    if (!api.inTauri() || !doc.project) return;
    try {
      const text = await api.readComments();
      if ((text ?? "") !== this.written) this.apply(text);
    } catch {
      /* the next reading will tell */
    }
  }

  reset() {
    this.list = [];
    this.problems = [];
    this.written = "";
    this.ready = false;
    this.trash.clear();
  }

  // ---- writing

  private save() {
    const text = this.list.length || this.written ? serializeComments(this.list) : "";
    if (text === this.written) return;
    this.written = text;
    if (!api.inTauri() || !doc.project) return;
    this.chain = this.chain
      .then(() => api.writeComments(text))
      .then(() => {
        this.writeFailed = false;
      })
      .catch((e) => {
        this.writeFailed = true;
        toast.show(api.describeError(e));
      });
  }

  /** Waits for what is being written (before the window closes). */
  flush(): Promise<void> {
    return this.chain;
  }

  private update(id: string, change: (c: Comment) => Comment): boolean {
    const i = this.list.findIndex((c) => c.id === id);
    if (i < 0) return false;
    this.list = this.list.map((c, k) => (k === i ? change(c) : c));
    this.save();
    return true;
  }

  private ids = () => idsOf(this.list);
  private now = () => new Date().toISOString();

  // ---- the editors: the passage follows the typing

  /** The passages that an editor has to show: the ones of the text of a scene, or of one of its notes (`note`); not a title. */
  wantedIn(sceneId: string, note?: string): MarkRange[] {
    const out: MarkRange[] = [];
    for (const c of this.list) {
      const found = this.located.get(c.id);
      if (!found?.ok) continue;
      const p = found.place;
      if (p.sceneId === sceneId && !p.title && p.note === note && p.block >= 0) out.push({ id: c.id, block: p.block, start: p.start, end: p.end, ...(p.endBlock !== undefined ? { endBlock: p.endBlock } : {}) });
    }
    return out;
  }

  /** The comments on a title (`sceneId`: its scene, the first one of the chapter, or the first of the novel), with the words they are
   * about: `start` and `end` are both 0 for a comment on the whole title. */
  titleMarks(kind: TitleKind, sceneId: string): { id: string; start: number; end: number; done: boolean }[] {
    const out: { id: string; start: number; end: number; done: boolean }[] = [];
    for (const c of this.list) {
      const found = this.located.get(c.id);
      if (!found?.ok || found.place.title !== kind || found.place.sceneId !== sceneId) continue;
      out.push({ id: c.id, start: found.place.start, end: found.place.end, done: !!c.done });
    }
    return out;
  }

  private setAnchor(id: string, anchor: Anchor) {
    const same = (a: Anchor, b: Anchor) =>
      a.file === b.file && a.scene === b.scene && a.aroundBefore === b.aroundBefore && a.text === b.text && a.aroundAfter === b.aroundAfter && a.note === b.note && a.paragraph === b.paragraph && a.span === b.span && a.title === b.title;
    const current = this.get(id);
    if (current && !same(current.anchor, anchor)) this.update(id, (c) => ({ ...c, anchor }));
  }

  /** A comment goes to the trash (its passage was erased). */
  private discard(id: string) {
    const c = this.get(id);
    if (!c) return;
    this.trash.set(id, c);
    this.list = this.list.filter((x) => x.id !== id);
    this.save();
  }

  /** What the editor of a scene reports once its text is in the document: where the passages are now. The anchors are made again from
   * there; a comment that was in the editor and is not any more is gone with its passage (the trash keeps it for an undo); one in the
   * trash whose passage is back (undone) comes back. Gives the ids that the editor holds now. */
  syncScene(sceneId: string, ranges: MarkRange[], held: ReadonlySet<string>, note?: string): Set<string> {
    const now = new Set<string>();
    for (const r of ranges) {
      now.add(r.id);
      if (!this.get(r.id)) {
        const back = this.trash.get(r.id);
        if (!back) continue; // (a mark of a comment that is not here any more: the editor takes it off)
        this.trash.delete(r.id);
        this.list = [...this.list, back];
      }
      const anchor = makeAnchor(doc.chapters, { sceneId, block: r.block, start: r.start, end: r.end, ...(r.endBlock !== undefined ? { endBlock: r.endBlock } : {}), ...(note !== undefined ? { note } : {}) });
      if (anchor) this.setAnchor(r.id, anchor);
    }
    for (const id of held) if (!now.has(id)) this.discard(id);
    this.save();
    return now;
  }

  /** The ids of the comments whose passage is in one of these scenes (the title of the scene and of its chapter included). */
  idsIn(sceneIds: Iterable<string>): string[] {
    const scenes = new Set(sceneIds);
    return this.list.filter((c) => {
      const found = this.located.get(c.id);
      return found?.ok && scenes.has(found.place.sceneId);
    }).map((c) => c.id);
  }

  /** The ids of the comments on the passages of one note. */
  idsInNote(sceneId: string, label: string): string[] {
    return this.list.filter((c) => {
      const found = this.located.get(c.id);
      return found?.ok && found.place.sceneId === sceneId && found.place.note === label;
    }).map((c) => c.id);
  }

  /** The scene or the chapter was deleted: its comments go with it. */
  drop(ids: string[]) {
    for (const id of ids) this.discard(id);
  }

  /**
   * An accepted proposal replaces `change` (offsets in the text of paragraph `block`, of the scene or of the note `note`) by a text of
   * `newLength` characters. Told BEFORE the text is changed; gives what to do AFTER: the passages that the change covers follow the
   * new text (or go, when it erases them), the ones after it move.
   */
  followChange(sceneId: string, note: string | undefined, block: number, change: Replacement): () => void {
    const moves: { id: string; to: { start: number; end: number } | null }[] = [];
    // the passages over several paragraphs: only an end that is in the paragraph that changes moves (what is between them is read again)
    const long: { id: string; first: number; last: number; start: number; end: number; to: { start: number; end: number } | null }[] = [];
    const before = this.paragraphsOf(sceneId, note);
    const count = before.length;
    const length = blockText(before[block] ?? "").length;
    for (const c of this.list) {
      const found = this.located.get(c.id);
      if (!found?.ok || found.place.sceneId !== sceneId || found.place.note !== note || found.place.title) continue;
      const { block: first, endBlock: last = first, start, end } = found.place;
      if (block < first || block > last) continue;
      if (first === last) moves.push({ id: c.id, to: followRange({ start, end }, change) });
      else {
        const part = block === first ? { start, end: length } : block === last ? { start: 0, end } : null;
        long.push({ id: c.id, first, last, start, end, to: part && followRange(part, change) });
      }
    }
    return () => {
      const now = this.paragraphsOf(sceneId, note);
      const gone = count - now.length; // (1 when the paragraph was emptied by the change and taken out)
      const after = change.start + change.newLength;
      for (const m of long) {
        let { first, last, start, end } = m;
        if (gone > 0) {
          last -= gone;
          if (block === m.first) start = 0;
          if (block === m.last) end = blockText(now[last] ?? "").length;
        } else {
          if (block === m.first) start = m.to ? m.to.start : after;
          if (block === m.last) end = m.to ? m.to.end : change.start;
        }
        this.setSpan(m.id, sceneId, note, { block: first, start, endBlock: last, end });
      }
      for (const m of moves) {
        if (!m.to) {
          this.discard(m.id);
          continue;
        }
        const anchor = makeAnchor(doc.chapters, { sceneId, block, start: m.to.start, end: m.to.end, ...(note !== undefined ? { note } : {}) });
        if (anchor) this.setAnchor(m.id, anchor);
      }
    };
  }

  /**
   * A title is changed from `before` to `after` (a keystroke, a rename, an accepted proposal). Told BEFORE; gives what to do AFTER: the
   * comments on words of it follow them (or go when the words are erased: the trash keeps them for an undo, and gives them back when the
   * words are back). A comment on the whole title stays on it.
   */
  followTitle(kind: TitleKind, id: string, before: string, after: string): () => void {
    const nothing = () => {};
    const sceneId =
      kind === "scene" ? id : kind === "chapter" ? doc.chapters.find((c) => c.id === id)?.scenes[0]?.id : doc.chapters.find((c) => !c.unloaded && c.scenes.length)?.scenes[0]?.id;
    if (!sceneId || before === after) return nothing;
    // what changed: the text between the part that is the same at the start and the part that is the same at the end
    let start = 0;
    while (start < before.length && start < after.length && before[start] === after[start]) start++;
    let tail = 0;
    while (tail < before.length - start && tail < after.length - start && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
    const change = { start, end: before.length - tail, newLength: after.length - start - tail };
    const moves: { id: string; to: { start: number; end: number } | null }[] = [];
    for (const m of this.titleMarks(kind, sceneId)) {
      if (m.end === m.start) continue; // (the whole title)
      moves.push({ id: m.id, to: followRange({ start: m.start, end: m.end }, change) });
    }
    return () => {
      for (const m of moves) {
        if (!m.to) {
          this.discard(m.id);
          continue;
        }
        const anchor = makeTitleAnchor(doc.chapters, sceneId, kind, { title: after, ...m.to });
        if (anchor) this.setAnchor(m.id, anchor);
      }
      // the words came back (the change was undone): so does their comment
      for (const [trashed, c] of [...this.trash]) {
        if (c.anchor.title !== kind || !c.anchor.text || this.get(trashed)) continue;
        const found = locateAnchor(doc.chapters, c.anchor, doc.projectTitle);
        if (found.ok && found.place.title === kind && found.place.sceneId === sceneId) {
          this.trash.delete(trashed);
          this.list = [...this.list, c];
        }
      }
      this.save();
    };
  }

  /** Whole paragraphs `block` … `block + count - 1` are replaced by `now` paragraphs: the comments in them go (none now) or follow the new
   * paragraph at the same rank (the last one when there are fewer). Told before; gives what to do after. */
  followParagraphs(sceneId: string, block: number, count: number, now: number): () => void {
    const moves: { id: string; rank: number }[] = [];
    // the passages over several paragraphs that hold some of the replaced ones, or the place where new ones are put in
    const long: { id: string; first: number; last: number; start: number; end: number }[] = [];
    for (const c of this.list) {
      const found = this.located.get(c.id);
      if (!found?.ok || found.place.sceneId !== sceneId || found.place.note !== undefined || found.place.title) continue;
      const { block: first, endBlock: last = first, start, end } = found.place;
      if (first === last) {
        if (first >= block && first < block + count) moves.push({ id: c.id, rank: first - block });
      } else if (first < block + count && last >= block) long.push({ id: c.id, first, last, start, end });
    }
    return () => {
      const texts = () => this.paragraphsOf(sceneId).map((paragraph) => blockText(paragraph));
      // (where the paragraph of rank `rank` among the replaced ones goes: the new one of the same rank, the last one when there are fewer)
      const newRank = (rank: number) => block + Math.min(rank, now - 1);
      for (const m of long) {
        const all = texts();
        let { first, last, start, end } = m;
        if (first >= block) {
          first = now > 0 ? newRank(first - block) : block;
          start = 0;
        }
        if (last >= block + count) last += now - count;
        else {
          last = now > 0 ? newRank(last - block) : block - 1;
          end = (all[last] ?? "").length;
        }
        this.setSpan(m.id, sceneId, undefined, { block: first, start, endBlock: last, end });
      }
      for (const m of moves) {
        if (now === 0) {
          this.discard(m.id);
          continue;
        }
        const target = block + Math.min(m.rank, now - 1);
        const paragraph = doc.findScene(sceneId)?.paragraphs[target];
        if (paragraph === undefined) continue;
        const length = blockText(paragraph).length;
        const anchor = makeAnchor(doc.chapters, { sceneId, block: target, start: 0, end: length });
        if (anchor) this.setAnchor(m.id, anchor);
      }
    };
  }

  private paragraphsOf(sceneId: string, note?: string): string[] {
    const scene = doc.findScene(sceneId);
    return (note !== undefined ? scene?.notes?.find((n) => n.label === note)?.paragraphs : scene?.paragraphs) ?? [];
  }

  /** The anchor of a passage over several paragraphs made again after a change; the comment goes when nothing is left of its passage. */
  private setSpan(id: string, sceneId: string, note: string | undefined, span: Span & { endBlock: number }) {
    const kept = span.endBlock >= span.block ? trimSpan(this.paragraphsOf(sceneId, note).map((paragraph) => blockText(paragraph)), span) : null;
    if (!kept) {
      this.discard(id);
      return;
    }
    const anchor = makeAnchor(doc.chapters, { sceneId, ...kept, ...(note !== undefined ? { note } : {}) });
    if (anchor) this.setAnchor(id, anchor);
  }

  // ---- what the author does

  /** A new comment on a passage (or a title): its id. */
  add(anchor: Anchor, body: string, by: string): string {
    const comment: Comment = { id: newCommentId(this.ids()), by, at: this.now(), body, anchor, replies: [] };
    this.list = [...this.list, comment];
    this.save();
    return comment.id;
  }

  /**
   * The comments of a batch of Claude (the doubts and repetitions it points out), added together. One that is here already (same author,
   * same words, same passage) is not added again. `written`: the file holds them (when not, they are offered again next time).
   */
  async addFromClaude(items: { anchor: Anchor; body: string; by: string; at: string }[]): Promise<{ added: string[]; written: boolean }> {
    const list = [...this.list];
    const taken = new Set(idsOf(list));
    const added: string[] = [];
    for (const item of items) {
      if (list.some((c) => c.by === item.by && c.body === item.body && c.anchor.file === item.anchor.file && c.anchor.text === item.anchor.text)) continue;
      const id = newCommentId(taken);
      taken.add(id);
      list.push({ id, by: item.by, at: item.at, body: item.body, anchor: item.anchor, replies: [] });
      added.push(id);
    }
    if (added.length) {
      this.list = list;
      this.save();
    }
    await this.chain;
    return { added, written: !this.writeFailed };
  }

  /**
   * The comments read from a Word document (B32): the ones that are not here yet are added, with their replies. One that is here (the
   * same `wordKey`) only gets the replies it does not have, and is closed when Word says its thread is resolved (never opened again).
   * `closed`: the threads that are closed by this import (new ones that are resolved, and ones that were open here).
   */
  addImported(items: ImportedComment[]): { added: number; replies: number; known: number; closed: number } {
    const out = { added: 0, replies: 0, known: 0, closed: 0 };
    if (!items.length) return out;
    const list = [...this.list];
    const taken = new Set(idsOf(list));
    const fresh = () => {
      const id = newCommentId(taken);
      taken.add(id);
      return id;
    };
    // the same words by the same author at the same minute: the document is the one this project was exported to (a comment made here
    // and written in it comes back); only the ones that come from Word have a key
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    const same = (a: Pick<Reply, "by" | "at" | "body">, b: Pick<Reply, "by" | "at" | "body">) => a.by === b.by && a.at.slice(0, 16) === b.at.slice(0, 16) && norm(a.body) === norm(b.body);
    const is = (known: Reply, item: Omit<Reply, "id">) => (known.wordKey ? known.wordKey === item.wordKey : same(known, item));
    for (const item of items) {
      const at = list.findIndex((c) => is(c, item));
      if (at < 0) {
        const { replies, ...rest } = item;
        list.push({ ...rest, id: fresh(), replies: replies.map((r) => ({ ...r, id: fresh() })) });
        out.added++;
        out.replies += replies.length;
        if (item.done) out.closed++;
        continue;
      }
      out.known++;
      let current = list[at];
      const more = item.replies.filter((r) => !current.replies.some((known) => is(known, r)));
      if (more.length) {
        current = { ...current, replies: [...current.replies, ...more.map((r) => ({ ...r, id: fresh() }))] };
        out.replies += more.length;
      }
      if (item.done && !current.done) {
        current = { ...current, done: true };
        out.closed++;
      }
      list[at] = current;
    }
    this.list = list;
    this.save();
    return out;
  }

  /** An answer to a comment; refused when the thread is closed. Its id, or null. */
  reply(id: string, body: string, by: string): string | null {
    const root = this.get(id);
    if (!root || root.done) return null;
    const reply: Reply = { id: newCommentId(this.ids()), by, at: this.now(), body };
    this.update(id, (c) => ({ ...c, replies: [...c.replies, reply] }));
    return reply.id;
  }

  /** Changes the text of a comment or of a reply; it is marked as changed. */
  edit(id: string, body: string): boolean {
    const stamp = this.now();
    if (this.get(id)) return this.update(id, (c) => (c.body === body ? c : { ...c, body, edited: stamp }));
    const owner = this.list.find((c) => c.replies.some((r) => r.id === id));
    if (!owner) return false;
    return this.update(owner.id, (c) => ({ ...c, replies: c.replies.map((r) => (r.id === id && r.body !== body ? { ...r, body, edited: stamp } : r)) }));
  }

  /** Closes a thread (the comment and its replies), or opens it again. */
  setDone(id: string, done: boolean, by: string): boolean {
    return this.update(id, (c) => {
      const { closed: _closed, done: _done, ...rest } = c;
      return done ? { ...rest, done: true, closed: { by, at: this.now() } } : rest;
    });
  }

  /** Deletes a comment with its replies, or a reply alone. */
  remove(id: string): boolean {
    if (this.get(id)) {
      this.list = this.list.filter((c) => c.id !== id);
      this.save();
      return true;
    }
    const owner = this.list.find((c) => c.replies.some((r) => r.id === id));
    return owner ? this.update(owner.id, (c) => ({ ...c, replies: c.replies.filter((r) => r.id !== id) })) : false;
  }

}

export const comments = new CommentsStore();
// (the comments on the words of a title follow the changes of the title)
doc.titleHook = (kind, id, before, after) => comments.followTitle(kind, id, before, after);
