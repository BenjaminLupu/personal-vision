// The passages of the comments in the editor of a scene (BACKLOG.md, B32): they are marks of the document (see schema.ts), so the
// editor follows them while the text is typed in, and undoing brings them back with the text. This reads them (where each comment is
// now) and puts them in (from where the store says each comment is). The marks are never written to the files.
import type { Node as PMNode } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { schema } from "./schema";
import { positionIn, textblocks } from "./positions";
import type { SceneMap } from "$lib/revision/diff";

/** A passage: in the paragraph `block` of the scene, from `start` to `end` (offsets in the text of the paragraph). */
export type MarkRange = { id: string; block: number; start: number; end: number };

/** Where each comment is in a document: the part of its passage in its first paragraph. */
export function commentRanges(doc: PMNode): MarkRange[] {
  const out = new Map<string, MarkRange>();
  textblocks(doc).forEach(({ node }, block) => {
    let offset = 0;
    node.forEach((child) => {
      const length = child.isText ? child.text!.length : child.type.name === "footnote_ref" ? 0 : 1;
      for (const mark of child.marks) {
        if (mark.type !== schema.marks.comment) continue;
        const id = String(mark.attrs.id);
        const seen = out.get(id);
        if (!seen) out.set(id, { id, block, start: offset, end: offset + length });
        else if (seen.block === block) {
          seen.start = Math.min(seen.start, offset);
          seen.end = Math.max(seen.end, offset + length);
        }
      }
      offset += length;
    });
  });
  return [...out.values()];
}

/**
 * The transaction that makes the marks of a document the ones wanted: the marks of comments that are not wanted any more are taken
 * off, those that are wanted and not there are put on (a point is the character after it, or before it at the end of a paragraph).
 * Null when there is nothing to do. It is no step of the history: undoing never takes a comment off the text it was put on.
 */
export function reconcileMarks(state: EditorState, wanted: MarkRange[], layout: SceneMap | null = null): Transaction | null {
  const tr = state.tr;
  let changed = false;
  const ids = new Set(wanted.map((w) => w.id));
  state.doc.descendants((node, pos) => {
    if (!node.isText) return true;
    for (const mark of node.marks) {
      if (mark.type === schema.marks.comment && !ids.has(String(mark.attrs.id))) {
        tr.removeMark(pos, pos + node.nodeSize, mark);
        changed = true;
      }
    }
    return true;
  });
  const present = new Set(commentRanges(state.doc).map((r) => r.id));
  const blocks = textblocks(state.doc);
  for (const original of wanted) {
    let w = original;
    if (layout) {
      // (the editor holds the text of a revision: the passage is where its words are now, and nowhere when they were taken out)
      const a = layout.toProposed(w.block, w.start);
      const z = layout.toProposed(w.block, Math.max(w.end, w.start));
      if (!a || !z || a.block !== z.block) continue;
      w = { ...w, block: a.block, start: a.offset, end: z.offset };
    }
    if (present.has(w.id)) continue;
    const block = blocks[w.block];
    if (!block) continue;
    let from = block.pos + 1 + positionIn(block.node, w.start, false);
    let to = block.pos + 1 + positionIn(block.node, Math.max(w.end, w.start), true);
    if (to <= from) {
      // a point: the character after it, else the one before
      to = block.pos + 1 + positionIn(block.node, w.start + 1, true);
      if (to <= from) {
        from = block.pos + 1 + positionIn(block.node, Math.max(0, w.start - 1), false);
        to = block.pos + 1 + positionIn(block.node, w.start, true);
      }
    }
    if (to <= from) continue;
    tr.addMark(from, to, schema.marks.comment.create({ id: w.id }));
    changed = true;
  }
  return changed ? tr.setMeta("addToHistory", false).setMeta("commentMarks", true) : null;
}
