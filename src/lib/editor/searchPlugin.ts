// Highlights the occurrences of the search in one scene's editor: all of them
// in yellow, the current one stronger. The decorations are rebuilt from the
// search store on every transaction, so the editor only has to be told (with a
// transaction carrying the "search" meta) when the search changes.
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { positionIn } from "./positions";
import { search } from "$lib/stores/search.svelte";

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
