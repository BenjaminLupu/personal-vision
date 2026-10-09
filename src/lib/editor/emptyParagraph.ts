// The Enter key and the empty paragraph (BACKLOG.md, B26): an author who presses Enter twice asks for one empty
// paragraph, not for several, so Enter does nothing in an empty paragraph that follows another empty one.
import type { EditorState } from "prosemirror-state";

/** True when Enter must be swallowed: the cursor is in an empty paragraph and the paragraph before it is empty too. */
export function enterIsRedundant(state: EditorState): boolean {
  const sel = state.selection;
  const parent = sel.$from.parent;
  if (!sel.empty || parent.type.name !== "paragraph" || parent.content.size > 0) return false;
  const at = sel.$from.index(-1);
  if (at === 0) return false;
  const before = sel.$from.node(-1).child(at - 1);
  return before.type.name === "paragraph" && before.content.size === 0;
}
