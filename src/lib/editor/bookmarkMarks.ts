// The marker "where I am" in the editor of a scene (BACKLOG.md, B45): the character before the point carries a mark of the document (see
// schema.ts), so the editor follows it while the text is typed in, and the marker goes when that character is erased. This reads where
// the mark is, and puts it in from where the store says the marker is. The mark is never written to the files.
import type { Node as PMNode } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { schema } from "./schema";
import { positionIn, textblocks } from "./positions";
import type { SceneMap } from "$lib/revision/diff";

/** Where the point is: the paragraph `block`, and the offset in its text (the end of the marked character). */
export type BookmarkSpot = { block: number; offset: number };

export function bookmarkRange(doc: PMNode): BookmarkSpot | null {
  let found: BookmarkSpot | null = null;
  textblocks(doc).forEach(({ node }, block) => {
    let offset = 0;
    node.forEach((child) => {
      const length = child.isText ? child.text!.length : child.type.name === "footnote_ref" ? 0 : 1;
      offset += length;
      if (!found && child.isText && child.marks.some((m) => m.type === schema.marks.bookmark)) found = { block, offset };
    });
  });
  return found;
}

/**
 * The transaction that makes the mark the one wanted: taken off where it is not wanted, put on the character before the point where it
 * is. Null when there is nothing to do. It is no step of the history. `layout`: the editor holds the text of a revision, and the place
 * of the files is laid on it.
 */
export function reconcileBookmark(state: EditorState, wanted: BookmarkSpot | null, layout: SceneMap | null = null): Transaction | null {
  let spot = wanted;
  if (spot && layout) {
    const mapped = layout.toProposed(spot.block, spot.offset);
    spot = mapped ? { block: mapped.block, offset: mapped.offset } : null;
  }
  const now = bookmarkRange(state.doc);
  if (now && spot && now.block === spot.block && now.offset === spot.offset) return null;
  if (!now && !spot) return null;
  const tr = state.tr;
  state.doc.descendants((node, pos) => {
    if (!node.isText) return true;
    for (const mark of node.marks) if (mark.type === schema.marks.bookmark) tr.removeMark(pos, pos + node.nodeSize, mark);
    return true;
  });
  if (spot && spot.offset > 0) {
    const block = textblocks(state.doc)[spot.block];
    if (block) {
      const from = block.pos + 1 + positionIn(block.node, spot.offset - 1, false);
      const to = block.pos + 1 + positionIn(block.node, spot.offset, true);
      if (to > from) tr.addMark(from, to, schema.marks.bookmark.create());
    }
  }
  return tr.steps.length ? tr.setMeta("addToHistory", false).setMeta("bookmarkMarks", true) : null;
}
