// Shows Claude's proposed modifications in one scene's editor: the passage to replace struck through in
// red, the new text after it in green (no highlighting, no underline). The decorations are rebuilt from the
// exchange store on every transaction, so the editor only has to be told (a transaction with the "changes"
// meta) when the proposals change. Nothing here touches the text.
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { leafTextOf, positionIn, textblocks } from "./positions";
import { exchange } from "$lib/stores/exchange.svelte";
import { parseInline, plainText } from "$lib/project/inline";

/** The new text as a widget: its emphasis kept, and the key of its proposal so the pointer can find it. */
function insertion(markdown: string, key: string, classes: string): HTMLElement {
  const root = document.createElement("span");
  root.className = "chg-ins" + classes;
  root.dataset.chg = key;
  for (const s of parseInline(markdown)) {
    if (s.br) {
      root.append(document.createElement("br"));
      continue;
    }
    let node: Node = document.createTextNode(s.text);
    if (s.em) node = wrap("em", node);
    if (s.strong) node = wrap("strong", node);
    root.append(node);
  }
  return root;
}

function wrap(tag: "em" | "strong", child: Node): HTMLElement {
  const el = document.createElement(tag);
  el.append(child);
  return el;
}

/** `noteLabel`: the editor is the one of a footnote (B11), which shows the proposals about that note and no others. */
export function changesPlugin(sceneId: string, noteLabel?: string): Plugin {
  return new Plugin({
    props: {
      decorations(state) {
        const items = exchange.placed.filter((c) => c.place!.sceneId === sceneId && c.place!.note === noteLabel);
        if (!items.length) return null;
        const currentKey = exchange.current?.key;
        const hotKey = exchange.hotKey;
        const blocks = textblocks(state.doc).map(({ node, pos }) => ({ node, offset: pos }));
        const decorations: Decoration[] = [];
        for (const item of items) {
          const { place, change, key } = item;
          const block = blocks[place!.block];
          if (!block?.node.isTextblock) continue;
          // typing not yet reported to the document: the places are those of the text before it, so wait
          const text = block.node.textBetween(0, block.node.content.size, "\n", leafTextOf);
          if (text.slice(place!.start, place!.end) !== plainText(change.before)) continue;
          const from = block.offset + 1 + positionIn(block.node, place!.start, false);
          const to = block.offset + 1 + positionIn(block.node, place!.end, true);
          const classes = (key === currentKey ? " chg-current" : "") + (key === hotKey ? " hot" : "");
          if (to > from) decorations.push(Decoration.inline(from, to, { class: "chg-del" + classes, "data-chg": key }));
          if (change.after) decorations.push(Decoration.widget(to, () => insertion(change.after, key, classes), { side: 1, key: `ins:${key}:${classes}:${change.after}` }));
        }
        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      }
    }
  });
}
