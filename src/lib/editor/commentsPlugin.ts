// Shows the passages of the comments in the editor of a scene (BACKLOG.md, B32): a soft amber underline under each (grey when the thread
// is closed, firmer for the current comment and the one under the pointer), and a small bubble at its end. The passages themselves are
// marks of the document (commentMarks.ts); this only draws them, from the store, when the editor is told (a transaction with the
// "comments" meta) or the text changes. Nothing here touches the text.
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";
import { schema } from "./schema";
import { comments } from "$lib/stores/comments.svelte";
import { commentsPanel } from "$lib/stores/commentsPanel.svelte";

const key = new PluginKey<DecorationSet>("comments");

/** The little bubble, raised like an exponent, at the end of a passage: it opens the comment. */
function bubble(id: string, done: boolean, hot: boolean, current: boolean): HTMLElement {
  const el = document.createElement("span");
  el.className = "cmt-bubble" + (done ? " cmt-done" : "") + (hot ? " cmt-hot" : "") + (current ? " cmt-current" : "");
  el.dataset.comment = id;
  el.contentEditable = "false";
  // (the outline of the icon of the navigation: not filled)
  el.innerHTML =
    '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/></svg>';
  return el;
}

function build(doc: PMNode): DecorationSet {
  const out: Decoration[] = [];
  const last = new Map<string, number>();
  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    for (const mark of node.marks) {
      if (mark.type !== schema.marks.comment) continue;
      const id = String(mark.attrs.id);
      const c = comments.get(id);
      if (c?.done && !commentsPanel.showClosed) continue; // (a closed comment is hidden unless the switch of the tab is on; the mark stays, so it follows the typing)
      const classes = ["cmt-on"];
      if (c?.done) classes.push("cmt-done");
      if (commentsPanel.current === id) classes.push("cmt-current");
      if (commentsPanel.hot === id) classes.push("cmt-hot");
      out.push(Decoration.inline(pos, pos + node.nodeSize, { class: classes.join(" ") }));
      last.set(id, pos + node.nodeSize);
    }
    return true;
  });
  for (const [id, end] of last) {
    const hot = commentsPanel.over === id;
    const current = commentsPanel.current === id && commentsPanel.tabShown;
    out.push(
      Decoration.widget(end, () => bubble(id, !!comments.get(id)?.done, hot, current), {
        side: 1,
        key: `cmt-${id}-${hot ? 1 : 0}-${current ? 1 : 0}-${comments.get(id)?.done ? 1 : 0}`
      })
    );
  }
  return DecorationSet.create(doc, out);
}

export function commentsPlugin(): Plugin {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_config, state) => build(state.doc),
      apply: (tr, old, _before, state) => (tr.docChanged || tr.getMeta("comments") ? build(state.doc) : old)
    },
    props: {
      decorations: (state) => key.getState(state)
    }
  });
}
