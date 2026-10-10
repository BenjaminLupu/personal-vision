// `resources/comments.yaml`: how the comments are written and read (see model.ts). A comment that cannot be understood is left out
// and said (never half-used); the others are kept, so that a file edited by hand, or touched by a synchronisation, does not lose them all.
import { parse, stringify } from "yaml";
import { t } from "$lib/i18n";
import type { Anchor, Comment, Reaction, Reply } from "./model";

const str = (v: unknown): string => (typeof v === "string" ? v : v instanceof Date ? v.toISOString() : typeof v === "number" ? String(v) : "");

function reactionsOf(value: unknown): Reaction[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: Reaction[] = [];
  for (const v of value) {
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const emoji = str(o.emoji);
      const by = str(o.by);
      if (emoji && by && !out.some((r) => r.emoji === emoji && r.by === by)) out.push({ emoji, by });
    }
  }
  return out.length ? out : undefined;
}

function replyOf(o: Record<string, unknown>): Reply | null {
  const id = str(o.id);
  const body = str(o.body);
  if (!id || !str(o.by)) return null;
  const reply: Reply = { id, by: str(o.by), at: str(o.at), body };
  if (str(o.edited)) reply.edited = str(o.edited);
  const reactions = reactionsOf(o.reactions);
  if (reactions) reply.reactions = reactions;
  if (str(o.word_key)) reply.wordKey = str(o.word_key);
  return reply;
}

function anchorOf(o: Record<string, unknown>): Anchor | null {
  const title = str(o.title);
  const kind = title === "scene" || title === "chapter" || title === "project" ? title : undefined;
  const file = str(o.file);
  const scene = str(o.scene);
  // (a comment on the title of the project has no file; any other has one, and a scene)
  if (kind !== "project" && !file) return null;
  if (kind !== "project" && kind !== "chapter" && !scene) return null;
  const anchor: Anchor = { file, scene, aroundBefore: str(o.around_before), text: str(o.text), aroundAfter: str(o.around_after) };
  if (kind) anchor.title = kind;
  if (str(o.note)) anchor.note = str(o.note);
  if (typeof o.paragraph === "number" && Number.isInteger(o.paragraph) && o.paragraph >= 0) anchor.paragraph = o.paragraph;
  return anchor;
}

/** The comments of a file, and what was left out (a line each). Nothing, or a file that is not a list: no comment. */
export function parseComments(text: string | null | undefined): { comments: Comment[]; problems: string[] } {
  const problems: string[] = [];
  if (!text || !text.trim()) return { comments: [], problems };
  let data: unknown;
  try {
    data = parse(text);
  } catch (e) {
    return { comments: [], problems: [t("the file of the comments is not valid YAML: {error}", { error: e instanceof Error ? e.message.split("\n")[0] : String(e) })] };
  }
  const list = data && typeof data === "object" ? (data as Record<string, unknown>).comments : null;
  if (!Array.isArray(list)) return { comments: [], problems: data ? [t("the file of the comments has no list of comments")] : [] };
  const seen = new Set<string>();
  const comments: Comment[] = [];
  list.forEach((item, index) => {
    const o = item && typeof item === "object" ? (item as Record<string, unknown>) : null;
    const root = o ? replyOf(o) : null;
    const anchor = o ? anchorOf(o) : null;
    if (!o || !root || !anchor || seen.has(root.id)) {
      problems.push(t("comment {n} of the file is not read (no author, no place, or an id already used)", { n: index + 1 }));
      return;
    }
    seen.add(root.id);
    const replies: Reply[] = [];
    for (const r of Array.isArray(o.replies) ? o.replies : []) {
      const reply = r && typeof r === "object" ? replyOf(r as Record<string, unknown>) : null;
      if (reply && !seen.has(reply.id)) {
        seen.add(reply.id);
        replies.push(reply);
      }
    }
    const comment: Comment = { ...root, anchor, replies };
    if (o.done === true) {
      comment.done = true;
      const by = str(o.closed_by);
      if (by) comment.closed = { by, at: str(o.closed_at) };
    }
    comments.push(comment);
  });
  return { comments, problems };
}

const replyOut = (r: Reply) => ({
  id: r.id,
  by: r.by,
  at: r.at,
  body: r.body,
  ...(r.edited ? { edited: r.edited } : {}),
  ...(r.reactions?.length ? { reactions: r.reactions.map((x) => ({ emoji: x.emoji, by: x.by })) } : {}),
  ...(r.wordKey ? { word_key: r.wordKey } : {})
});

export function serializeComments(comments: Comment[]): string {
  return stringify({
    version: 1,
    comments: comments.map((c) => ({
      ...replyOut(c),
      file: c.anchor.file,
      scene: c.anchor.scene,
      ...(c.anchor.title ? { title: c.anchor.title } : {}),
      around_before: c.anchor.aroundBefore,
      text: c.anchor.text,
      around_after: c.anchor.aroundAfter,
      ...(c.anchor.note !== undefined ? { note: c.anchor.note } : {}),
      ...(c.anchor.paragraph !== undefined ? { paragraph: c.anchor.paragraph } : {}),
      ...(c.done ? { done: true, ...(c.closed ? { closed_by: c.closed.by, closed_at: c.closed.at } : {}) } : {}),
      ...(c.replies.length ? { replies: c.replies.map(replyOut) } : {})
    }))
  });
}
