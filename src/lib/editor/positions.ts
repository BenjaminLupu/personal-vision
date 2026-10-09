// Where a character offset of a block's text is in its ProseMirror node. A search
// finds its occurrences in the text of a block (a hard break counts as one
// character, "\n"); highlighting and replacing need the positions in the document.
import type { Node as PMNode } from "prosemirror-model";

/** The textblocks of a document in reading order, each with its position (before it): an item of a list is one. */
export function textblocks(doc: PMNode): { node: PMNode; pos: number }[] {
  const out: { node: PMNode; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    out.push({ node, pos });
    return false;
  });
  return out;
}

/** The position inside a textblock of a character offset in its text. At a boundary between
 * two nodes, the start of a range takes the next node and the end takes the previous one. */
export function positionIn(block: PMNode, offset: number, end: boolean): number {
  let pos = 0;
  let left = offset;
  for (let i = 0; i < block.childCount; i++) {
    const child = block.child(i);
    // the call of a footnote has no text (it counts for nothing in a search), though it takes one position
    const length = child.isText ? child.text!.length : child.type.name === "footnote_ref" ? 0 : 1;
    if (end ? left <= length : left < length) return pos + (child.isText ? left : Math.min(left, 1));
    left -= length;
    pos += child.nodeSize;
  }
  return pos;
}

/** The text of a textblock as a search sees it: a hard break is "\n", the call of a footnote nothing (see `positionIn`). */
export const leafTextOf = (node: PMNode): string => (node.type.name === "hard_break" ? "\n" : "");
