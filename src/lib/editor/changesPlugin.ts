// Shows Claude's proposed modifications in one scene's editor: the passage to replace struck through in
// red, the new text after it in green (no highlighting, no underline). The decorations are rebuilt from the
// exchange store on every transaction, so the editor only has to be told (a transaction with the "changes"
// meta) when the proposals change. Nothing here touches the text.
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { makeEditable } from "./proposalEditor";
import { leafTextOf, positionIn, textblocks } from "./positions";
import { exchange } from "$lib/stores/exchange.svelte";
import { revise } from "$lib/stores/revise.svelte";
import { sceneMap } from "./revisionPlugin";
import { parseInline, plainText } from "$lib/project/inline";
import { isListItem, listItemText } from "$lib/project/paragraphs";
import { blocksOf } from "$lib/exchange/locate";
import { blockText } from "$lib/search/engine";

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
    if (s.sup) node = wrap("sup", node);
    node = voiced(s, node);
    root.append(node);
  }
  return root;
}

/** The call of a note that a proposal puts in: a small green mark at its place. */
function insertedCall(key: string, classes: string): HTMLElement {
  const el = document.createElement("sup");
  el.className = "chg-ins call-new" + classes;
  el.dataset.chg = key;
  el.textContent = "+";
  return el;
}

/** The new paragraphs of a change of whole paragraphs, one after the other (a bullet for an item of a list). */
function insertedParagraphs(markdown: string, key: string, classes: string): HTMLElement {
  const root = document.createElement("div");
  root.className = "chg-ins-block" + classes;
  root.dataset.chg = key;
  for (const block of blocksOf(markdown)) {
    const p = document.createElement("p");
    const item = isListItem(block);
    if (item) p.append(document.createTextNode("• "));
    for (const s of parseInline(item ? listItemText(block) : block)) {
      if (s.br) {
        p.append(document.createElement("br"));
        continue;
      }
      let node: Node = document.createTextNode(s.text);
      if (s.em) node = wrap("em", node);
      if (s.strong) node = wrap("strong", node);
      if (s.sup) node = wrap("sup", node);
      node = voiced(s, node);
      p.append(node);
    }
    if (!p.childNodes.length) p.append(document.createElement("br")); // (an empty paragraph keeps its line)
    root.append(p);
  }
  return root;
}

/** The new text as it is shouted (capitals) or lowered (a smaller size). */
function voiced(s: { scream?: boolean; small?: number }, child: Node): Node {
  let node = child;
  if (s.small) {
    const el = document.createElement("span");
    el.className = `small s${s.small}`;
    el.append(node);
    node = el;
  }
  if (s.scream) {
    const el = document.createElement("span");
    el.className = "scream";
    el.append(node);
    node = el;
  }
  return node;
}

function wrap(tag: "em" | "strong" | "sup", child: Node): HTMLElement {
  const el = document.createElement(tag);
  el.append(child);
  return el;
}

/** What frees the editor that a green text may hold (by the element of the widget). */
const editors = new WeakMap<Node, { destroy: () => void }>();

/** The green text can be corrected in the page: a click on it turns it into an editor (see `proposalEditor.ts`). */
function editable(root: HTMLElement, key: string, markdown: string, paragraphs: boolean, outer: EditorView): HTMLElement {
  editors.set(root, makeEditable(root, { key, markdown, paragraphs, outer }));
  return root;
}

/** The events inside the editor of a green text are not the editor of the scene's, and what the browser does there is not its typing. */
const widgetSpec = {
  stopEvent: (e: Event) => !!(e.target as Element | null)?.closest?.(".chg-editor"),
  ignoreSelection: true,
  destroy: (node: Node) => {
    editors.get(node)?.destroy();
    editors.delete(node);
  }
};

/** The marks "current" and "under the pointer" of the green texts that are drawn (they are not part of what identifies a widget: it keeps its editor). */
function frame(view: EditorView) {
  const current = exchange.current?.key;
  for (const el of view.dom.querySelectorAll<HTMLElement>(".chg-ins[data-chg], .chg-ins-block[data-chg]")) {
    if (el.classList.contains("call-new")) continue;
    el.classList.toggle("chg-current", el.dataset.chg === current);
    el.classList.toggle("hot", el.dataset.chg === exchange.hotKey);
  }
}

/** `noteLabel`: the editor is the one of a footnote (B11), which shows the proposals about that note and no others. */
export function changesPlugin(sceneId: string, noteLabel?: string): Plugin {
  return new Plugin({
    view: (view) => {
      frame(view);
      return { update: () => frame(view) };
    },
    props: {
      decorations(state) {
        // (with the mode "Propose changes" on, the revisions of the author are in the text itself: the revision plugin draws them)
        const own = (c: { batch: string }) => revise.on && revise.isMineName(c.batch);
        const items = exchange.placed.filter((c) => c.place!.sceneId === sceneId && c.place!.note === noteLabel && !own(c));
        if (!items.length) return null;
        // (and the text of the editor may differ from the files: a place of the files is laid on it)
        const layout = sceneMap(state);
        const currentKey = exchange.current?.key;
        const hotKey = exchange.hotKey;
        const blocks = textblocks(state.doc).map(({ node, pos }) => ({ node, offset: pos }));
        const decorations: Decoration[] = [];
        for (const item of items) {
          const { change, key } = item;
          let place = item.place;
          if (layout) {
            const whole = place!.count !== undefined;
            const a = layout.toProposed(place!.block, whole ? 0 : place!.start) ?? (whole && place!.block > 0 ? (() => {
              const before = layout.toProposed(place!.block - 1, 0);
              return before ? { block: before.block + 1, offset: 0 } : null;
            })() : null);
            const z = whole ? a : layout.toProposed(place!.block, place!.end);
            if (!a || !z || a.block !== z.block) continue;
            place = { ...place!, block: a.block, start: a.offset, end: z.offset };
          }
          const classes0 = (key === currentKey ? " chg-current" : "") + (key === hotKey ? " hot" : "");
          // whole paragraphs (B36): the paragraphs to replace struck through, the new ones after them
          if (place!.count !== undefined) {
            const gone = blocksOf(change.before);
            const shown = blocks.slice(place!.block, place!.block + place!.count);
            // (typing not yet reported to the document: wait, as for a passage)
            if (shown.length !== gone.length || shown.some((b, i) => b.node.textBetween(0, b.node.content.size, "\n", leafTextOf) !== blockText(gone[i]))) continue;
            for (const b of shown) decorations.push(Decoration.node(b.offset, b.offset + b.node.nodeSize, { class: "chg-del" + classes0, "data-chg": key }));
            if (change.after || key === exchange.editingKey) {
              const last = shown[shown.length - 1] ?? blocks[place!.block - 1];
              const at = last ? last.offset + last.node.nodeSize : (blocks[place!.block]?.offset ?? state.doc.content.size);
              decorations.push(
                Decoration.widget(at, (view) => editable(insertedParagraphs(change.after, key, classes0), key, change.after, true, view), { ...widgetSpec, side: 1, key: `insb:${key}:${exchange.editRev}` })
              );
            }
            continue;
          }
          // the call of a footnote (B41): to take out, it is struck through; to put in, a small mark in green
          if (change.call) {
            const target = blocks[place!.block];
            if (!target?.node.isTextblock) continue;
            if (change.call === "remove") {
              target.node.forEach((child, offset) => {
                if (child.type.name === "footnote_ref" && child.attrs.label === place!.call) {
                  const from = target.offset + 1 + offset;
                  decorations.push(Decoration.node(from, from + child.nodeSize, { class: "chg-del" + classes0, "data-chg": key }));
                }
              });
            } else {
              const at = target.offset + 1 + positionIn(target.node, place!.start, false);
              decorations.push(Decoration.widget(at, () => insertedCall(key, classes0), { side: 1, key: `call:${key}:${classes0}` }));
            }
            continue;
          }
          const block = blocks[place!.block];
          if (!block?.node.isTextblock) continue;
          // typing not yet reported to the document: the places are those of the text before it, so wait
          const text = block.node.textBetween(0, block.node.content.size, "\n", leafTextOf);
          if (text.slice(place!.start, place!.end) !== plainText(change.before)) continue;
          const from = block.offset + 1 + positionIn(block.node, place!.start, false);
          const to = block.offset + 1 + positionIn(block.node, place!.end, true);
          const classes = (key === currentKey ? " chg-current" : "") + (key === hotKey ? " hot" : "");
          if (to > from) decorations.push(Decoration.inline(from, to, { class: "chg-del" + classes, "data-chg": key }));
          if (change.after || key === exchange.editingKey) {
            decorations.push(Decoration.widget(to, (view) => editable(insertion(change.after, key, classes), key, change.after, false, view), { ...widgetSpec, side: 1, key: `ins:${key}:${exchange.editRev}` }));
          }
        }
        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      }
    }
  });
}
