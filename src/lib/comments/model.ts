// The comments of the author, the co-author and the editor (BACKLOG.md, B32): what a comment is, and how it is kept. They live in
// `resources/comments.yaml`, not in the chapters: the files of the chapters stay plain Markdown, and a comment finds its passage by the
// words around it, like a proposal (a passage that is gone makes it an orphan, which is shown and never lost). The model is the one of
// Word's own comments, so that they can be exported and read back: an author, a date, a text, a passage; a thread has one level of
// replies; a thread is open or closed ("resolved").
import type { Anchor } from "$lib/exchange/locate";

export type { Anchor };

/** The reactions: a short list of positive emojis. Word's file has no reactions: they go out as short replies (see the export). */
export const REACTIONS = ["😆", "👌", "🙏", "🤩"] as const;

/** `emoji` by `by`: one person puts one emoji of each kind at most. */
export type Reaction = { emoji: string; by: string };

/** A reply, or the start of a thread (a comment). `at` and `edited` are ISO 8601 dates. */
export type Reply = {
  id: string;
  by: string;
  at: string;
  body: string;
  /** The text was changed after it was written, and when. */
  edited?: string;
  reactions?: Reaction[];
  /** The identity of the comment in the Word document it was read from: reading the document again does not add it twice. */
  wordKey?: string;
};

export type Comment = Reply & {
  anchor: Anchor;
  /** The thread is closed: it can be read, not answered, until it is opened again. */
  done?: boolean;
  closed?: { by: string; at: string };
  replies: Reply[];
};

/** An id that is not any of `taken`. */
export function newCommentId(taken: Iterable<string> = []): string {
  const used = new Set(taken);
  for (;;) {
    const id = "c" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-2);
    if (!used.has(id)) return id;
  }
}

/** The ids of the comments and of their replies. */
export const idsOf = (comments: Comment[]): string[] => comments.flatMap((c) => [c.id, ...c.replies.map((r) => r.id)]);

/** The date as it is shown: `jj/mm/aaaa hh:mm` (local time). */
export function dateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** The reactions of a reply grouped by emoji, in the order of `REACTIONS` (others after), with who put each. */
export function reactionGroups(reactions: Reaction[] | undefined): { emoji: string; by: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const r of reactions ?? []) groups.set(r.emoji, [...(groups.get(r.emoji) ?? []), r.by]);
  const order = (e: string) => {
    const i = (REACTIONS as readonly string[]).indexOf(e);
    return i < 0 ? REACTIONS.length : i;
  };
  return [...groups].map(([emoji, by]) => ({ emoji, by })).sort((a, b) => order(a.emoji) - order(b.emoji));
}
