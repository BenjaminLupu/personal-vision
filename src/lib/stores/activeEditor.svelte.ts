// The scene editor the user is working in: Mise en forme (bold/italic) acts on
// it, and its selection decides whether the buttons read as pressed.
import type { EditorState } from "prosemirror-state";
import type { MarkType } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { toggleMark } from "prosemirror-commands";
import { schema } from "$lib/editor/schema";

function markActive(state: EditorState, type: MarkType): boolean {
  // (not destructured: `$from` as a variable name is reserved by Svelte in this file type)
  const sel = state.selection;
  if (sel.empty) return !!type.isInSet(state.storedMarks || sel.$from.marks());
  return state.doc.rangeHasMark(sel.from, sel.to, type);
}

class ActiveEditor {
  // a ProseMirror view must not be wrapped in a reactive proxy
  view = $state.raw<EditorView | null>(null);
  strong = $state(false);
  em = $state(false);

  attach(view: EditorView) {
    this.view = view;
    this.refresh(view.state);
  }
  /** The editor is going away (scene folded, chapter unmounted). */
  detach(view: EditorView) {
    if (this.view === view) {
      this.view = null;
      this.strong = this.em = false;
    }
  }
  refresh(state: EditorState) {
    this.strong = markActive(state, schema.marks.strong);
    this.em = markActive(state, schema.marks.em);
  }
  toggle(kind: "strong" | "em"): boolean {
    const view = this.view;
    if (!view) return false;
    toggleMark(schema.marks[kind])(view.state, view.dispatch);
    view.focus();
    this.refresh(view.state);
    return true;
  }
}

export const activeEditor = new ActiveEditor();
