// The comments of the project (BACKLOG.md, B32): what `resources/comments.yaml` holds, where each one is now, and what the author does
// with them (add, answer, change, close, delete, react). A comment finds its passage by the words around it; when they are gone, it is an
// orphan, listed apart and never lost. Every change is written at once (atomically, one after the other).
import * as api from "$lib/project/api";
import { toast } from "./toast.svelte";
import { doc } from "./document.svelte";
import { locateAnchor, type Located } from "$lib/exchange/locate";
import { newCommentId, idsOf, type Anchor, type Comment, type Reply } from "$lib/comments/model";
import { parseComments, serializeComments } from "$lib/comments/format";

class CommentsStore {
  list = $state<Comment[]>([]);
  /** What was left out of the file, in lines (a comment that could not be read). */
  problems = $state<string[]>([]);

  /** The text last written or read: what we write ourselves is not read again. */
  private written = "";
  private chain: Promise<void> = Promise.resolve();

  /** Where each comment is now (by its id): its place in the scene, or why it is not found any more. */
  located = $derived.by((): Map<string, Located> => {
    const out = new Map<string, Located>();
    for (const c of this.list) out.set(c.id, locateAnchor(doc.chapters, c.anchor));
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
  }

  // ---- writing

  private save() {
    const text = this.list.length || this.written ? serializeComments(this.list) : "";
    if (text === this.written) return;
    this.written = text;
    if (!api.inTauri() || !doc.project) return;
    this.chain = this.chain
      .then(() => api.writeComments(text))
      .catch((e) => toast.show(api.describeError(e)));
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

  /** A new comment on a passage (or a title): its id. */
  add(anchor: Anchor, body: string, by: string): string {
    const comment: Comment = { id: newCommentId(this.ids()), by, at: this.now(), body, anchor, replies: [] };
    this.list = [...this.list, comment];
    this.save();
    return comment.id;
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

  /** `by` puts `emoji` on a comment or a reply, or takes it off when it is there. */
  react(id: string, emoji: string, by: string): boolean {
    const toggle = <T extends Reply>(r: T): T => {
      const has = (r.reactions ?? []).some((x) => x.emoji === emoji && x.by === by);
      const reactions = has ? (r.reactions ?? []).filter((x) => !(x.emoji === emoji && x.by === by)) : [...(r.reactions ?? []), { emoji, by }];
      const { reactions: _old, ...rest } = r;
      return (reactions.length ? { ...rest, reactions } : rest) as T;
    };
    if (this.get(id)) return this.update(id, (c) => toggle(c));
    const owner = this.list.find((c) => c.replies.some((r) => r.id === id));
    return owner ? this.update(owner.id, (c) => ({ ...c, replies: c.replies.map((r) => (r.id === id ? toggle(r) : r)) })) : false;
  }
}

export const comments = new CommentsStore();
