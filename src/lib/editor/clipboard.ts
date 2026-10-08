// Cut, copy and paste from the context menu of the text (GUIDE.md, A3). The keyboard shortcuts are the
// browser's own; these do the same through the system clipboard when the menu is used. Pure: they take the
// state of an editor and say what to do, so the menu and the tests read the same rules.
import type { EditorState, Transaction } from "prosemirror-state";
import { textToSlice } from "./convert";
import { leafTextOf } from "./positions";

/** What a copy puts in the clipboard: the selected text, paragraphs apart by a blank line; no styles. */
export function selectedPlainText(state: EditorState): string {
  if (state.selection.empty) return "";
  const { content } = state.selection.content();
  return content.textBetween(0, content.size, "\n\n", leafTextOf);
}

/** Cut: the selection is removed (what is copied is `selectedPlainText`). Null when nothing is selected. */
export function cutTransaction(state: EditorState): Transaction | null {
  return state.selection.empty ? null : state.tr.deleteSelection().scrollIntoView();
}

/** Paste: whatever comes becomes plain text — a line stays in the paragraph, several lines become paragraphs. */
export function pasteTransaction(state: EditorState, text: string): Transaction | null {
  return text ? state.tr.replaceSelection(textToSlice(text)).scrollIntoView() : null;
}
