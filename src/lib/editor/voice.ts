// The two marks of the voice (BACKLOG.md, B55): someone shouts (the text is shown in capitals) and the voice is lowered (the text goes
// smaller, a step at a time). The command that moves a selection one step down or up lives here, for the buttons and the shortcut.
import type { Command, EditorState } from "prosemirror-state";
import type { Mark } from "prosemirror-model";
import { MAX_SMALL } from "$lib/project/inline";
import { schema } from "./schema";

const levelOf = (marks: readonly Mark[]): number => marks.find((m) => m.type === schema.marks.small)?.attrs.level ?? 0;
const clamp = (n: number) => Math.max(0, Math.min(MAX_SMALL, n));

/** How many steps the voice is lowered at the cursor, or, for a selection, at its most lowered place. */
export function loweredAt(state: EditorState): number {
  const sel = state.selection;
  if (sel.empty) return levelOf(state.storedMarks || sel.$from.marks());
  let level = 0;
  state.doc.nodesBetween(sel.from, sel.to, (node) => {
    if (node.isText) level = Math.max(level, levelOf(node.marks));
  });
  return level;
}

/** The step that a click leads to: one lower, or, from the lowest, back to the normal voice (the fourth click); one back up stops at the normal voice. */
const next = (now: number, delta: 1 | -1) => (delta === 1 && now === MAX_SMALL ? 0 : clamp(now + delta));

/** The selection goes one step lower (`delta` 1) or one step back up (`delta` -1), each piece of it from where it is: a text already at the
 * lowest step goes back to the normal voice at the next click (the fourth), and at the normal voice it stays there when going back up.
 * With no selection, what is typed next is the one that changes. */
export const lowerVoice = (delta: 1 | -1): Command => (state, dispatch) => {
  const type = schema.marks.small;
  const sel = state.selection;
  if (sel.empty) {
    const marks = state.storedMarks || sel.$from.marks();
    const now = levelOf(marks);
    const level = next(now, delta);
    if (level === now) return false;
    if (dispatch) {
      const others = marks.filter((m) => m.type !== type);
      dispatch(state.tr.setStoredMarks(level ? type.create({ level }).addToSet(others) : others));
    }
    return true;
  }
  const tr = state.tr;
  let changed = false;
  state.doc.nodesBetween(sel.from, sel.to, (node, pos) => {
    if (!node.isText) return;
    const from = Math.max(sel.from, pos);
    const to = Math.min(sel.to, pos + node.nodeSize);
    const now = levelOf(node.marks);
    const level = next(now, delta);
    if (level === now) return;
    changed = true;
    tr.removeMark(from, to, type);
    if (level) tr.addMark(from, to, type.create({ level }));
  });
  if (!changed) return false;
  if (dispatch) dispatch(tr);
  return true;
};
