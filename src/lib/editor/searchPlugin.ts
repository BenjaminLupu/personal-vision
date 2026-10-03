// Highlights the occurrences of the search in one scene's editor: all of them
// in yellow, the current one stronger. The decorations are rebuilt from the
// search store on every transaction, so the editor only has to be told (with a
// transaction carrying the "search" meta) when the search changes.
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";
import { search } from "$lib/stores/search.svelte";

/** The position inside a textblock of a character offset in its text (a hard break counts as
 * one character, "\n"). At a boundary between two nodes, the start of a range takes the next
 * node and the end takes the previous one. */
function positionIn(block: PMNode, offset: number, end: boolean): number {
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

export function searchPlugin(sceneId: string): Plugin {
  return new Plugin({
    props: {
      decorations(state) {
        const matcher = search.matcher;
        if (!matcher) return null;
        const current = search.current;
        const decorations: Decoration[] = [];
        let ordinal = 0;
        state.doc.forEach((block, offset) => {
          if (!block.isTextblock) return;
          const text = block.textBetween(0, block.content.size, "\n", "\n");
          for (const [start, end] of matcher(text)) {
            const isCurrent = current !== null && current.sceneId === sceneId && current.ordinal === ordinal;
            decorations.push(
              Decoration.inline(offset + 1 + positionIn(block, start, false), offset + 1 + positionIn(block, end, true), {
                class: isCurrent ? "search-hit current" : "search-hit"
              })
            );
            ordinal++;
          }
        });
        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      }
    }
  });
}
