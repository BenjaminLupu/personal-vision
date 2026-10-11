// Numbers the calls of the footnotes in one scene's editor (B11). A call is an atom without text; the number the
// reader sees is its place among all the calls of the novel, so it is not in the document: this plugin puts it in
// `data-n` on each call and the style writes it (`.fn-ref::before`). The numbers of the scenes before this one come
// from the document store; the editor only has to be told (a transaction with the "notes" meta) when they change.
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { doc } from "$lib/stores/document.svelte";
import { notesPane } from "$lib/stores/notesPane.svelte";

export function notesPlugin(sceneId: string): Plugin {
  return new Plugin({
    props: {
      decorations(state) {
        const base = doc.noteBases.get(sceneId) ?? 0;
        const open = notesPane.shown ? notesPane.open : null;
        const decorations: Decoration[] = [];
        let n = base;
        state.doc.descendants((node, pos) => {
          if (node.type.name !== "footnote_ref") return;
          n++;
          // the call of the note that is open in the tab looks as if the pointer were on it
          const active = open !== null && open.sceneId === sceneId && open.label === node.attrs.label;
          decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-n": String(n), ...(active ? { class: "fn-active" } : {}) }));
        });
        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      }
    }
  });
}
