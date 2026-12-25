// Marks the no-break spaces of the text, so that a small dot can show them (when the author asks for it: the class `show-nbsp` on the body,
// see app.css). A narrow one (U+202F) gets a filled dot, an ordinary one (U+00A0) a small ring. Nothing here touches the text; the marks
// are only decorations, found again when the text changes.
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";

const key = new PluginKey("nbsp");

/** The decorations of a document: one per no-break space. */
export function nbspDecorations(doc: PMNode): DecorationSet {
  const marks: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    const text = node.text!;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "\u202f") marks.push(Decoration.inline(pos + i, pos + i + 1, { class: "nb nb-thin" }));
      else if (text[i] === "\u00a0") marks.push(Decoration.inline(pos + i, pos + i + 1, { class: "nb nb-plain" }));
    }
    return false;
  });
  return DecorationSet.create(doc, marks);
}

export function nbspPlugin(): Plugin {
  return new Plugin({
    key,
    state: {
      init: (_config, state) => nbspDecorations(state.doc),
      apply: (tr, old) => (tr.docChanged ? nbspDecorations(tr.doc) : old)
    },
    props: {
      decorations: (state) => key.getState(state)
    }
  });
}
