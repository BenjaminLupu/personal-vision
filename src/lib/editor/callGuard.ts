// The call of a footnote counts as one character, so Backspace or Delete next to it, or a letter typed over it when it is selected, would
// delete the note by accident. A note is deleted on purpose (right-click on its number, or the Footnotes tab), never by the keyboard of the text:
// here the keys go across the call instead, which lets the author write between a word and its call ("mot,¹").
import { NodeSelection, Plugin, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { schema } from "./schema";

const isCall = (node: { type: unknown } | null | undefined) => node?.type === schema.nodes.footnote_ref;

/** Backspace or Delete with the cursor against a call, or on a selected call: the cursor goes across it (before it for Backspace, after it for
 * Delete) and nothing is deleted. Null when the key is not concerned (it goes on as usual). */
export function callKeyTransaction(state: EditorState, key: "Backspace" | "Delete"): Transaction | null {
  const sel = state.selection;
  if (sel instanceof NodeSelection && isCall(sel.node)) {
    return state.tr.setSelection(TextSelection.create(state.doc, key === "Backspace" ? sel.from : sel.to));
  }
  if (!sel.empty) return null;
  const $pos = sel.$from;
  if (key === "Backspace" && isCall($pos.nodeBefore)) return state.tr.setSelection(TextSelection.create(state.doc, $pos.pos - 1));
  if (key === "Delete" && isCall($pos.nodeAfter)) return state.tr.setSelection(TextSelection.create(state.doc, $pos.pos + 1));
  return null;
}

/** The arrow keys go across a call in one step (the editor would select it first, and the cursor would disappear for one key press). Left with a
 * call right before the cursor puts the cursor before it; Right with a call right after the cursor puts the cursor after it. */
export function callArrowTransaction(state: EditorState, key: "ArrowLeft" | "ArrowRight"): Transaction | null {
  const sel = state.selection;
  if (!sel.empty || sel instanceof NodeSelection) return null;
  const $pos = sel.$from;
  if (key === "ArrowLeft" && isCall($pos.nodeBefore)) return state.tr.setSelection(TextSelection.create(state.doc, $pos.pos - 1));
  if (key === "ArrowRight" && isCall($pos.nodeAfter)) return state.tr.setSelection(TextSelection.create(state.doc, $pos.pos + 1));
  return null;
}

export function callGuard(): Plugin {
  return new Plugin({
    props: {
      handleKeyDown(view, event) {
        if (event.key === "Backspace" || event.key === "Delete") {
          const tr = callKeyTransaction(view.state, event.key);
          if (!tr) return false;
          view.dispatch(tr.scrollIntoView());
          return true;
        }
        if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && !event.isComposing) {
          const tr = callArrowTransaction(view.state, event.key);
          if (!tr) return false;
          view.dispatch(tr.scrollIntoView());
          return true;
        }
        return false;
      },
      // a letter typed on a selected call goes before it (it does not replace it)
      handleTextInput(view, _from, _to, text) {
        const sel = view.state.selection;
        if (!(sel instanceof NodeSelection) || !isCall(sel.node)) return false;
        const at = sel.from;
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)));
        if (!view.someProp("handleTextInput", (f) => f(view, at, at, text, () => view.state.tr.insertText(text, at, at)))) view.dispatch(view.state.tr.insertText(text, at, at));
        return true;
      }
    }
  });
}
