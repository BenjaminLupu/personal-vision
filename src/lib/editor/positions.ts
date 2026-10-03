// Where a character offset of a block's text is in its ProseMirror node. A search
// finds its occurrences in the text of a block (a hard break counts as one
// character, "\n"); highlighting and replacing need the positions in the document.
import type { Node as PMNode } from "prosemirror-model";

/** The position inside a textblock of a character offset in its text. At a boundary between
 * two nodes, the start of a range takes the next node and the end takes the previous one. */
export function positionIn(block: PMNode, offset: number, end: boolean): number {
  let pos = 0;
  let left = offset;
  for (let i = 0; i < block.childCount; i++) {
    const child = block.child(i);
    const length = child.isText ? child.text!.length : 1;
    if (end ? left <= length : left < length) return pos + (child.isText ? left : Math.min(left, 1));
    left -= length;
    pos += child.nodeSize;
  }
  return pos;
}
