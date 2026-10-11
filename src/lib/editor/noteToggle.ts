// The drawer "Notes" (the tab at the foot of the editor, Ctrl+Alt+N): pulls the pane of the notes out on a note that is ON THE SCREEN, or, when
// no call is on the screen, on "no note open" with the arrows that reach the nearest one above or below; closes it when it is out, and puts
// the cursor back in the text right after the call.
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { notesPane, type NoteRef } from "$lib/stores/notesPane.svelte";

/** The calls of the novel by where they are in relation to the screen of the text (reading order inside each group). */
export type Around = { visible: { ref: NoteRef; y: number }[]; above: NoteRef[]; below: NoteRef[] };

/** The calls that are on the screen, above it and below it. A call whose chapter is not mounted has no place on the page: it is above if
 * no mounted call comes before it, below otherwise (the mounted chapters are side by side). */
export function around(): Around {
  const out: Around = { visible: [], above: [], below: [] };
  const page = document.querySelector<HTMLElement>("main.editor")?.getBoundingClientRect();
  if (!page) return out;
  let seen = false;
  for (const ref of notesPane.all()) {
    const el = activeEditor.callElement(ref.sceneId, ref.label);
    if (!el) {
      (seen ? out.below : out.above).push(ref);
      continue;
    }
    seen = true;
    const box = el.getBoundingClientRect();
    if (box.bottom < page.top) out.above.push(ref);
    else if (box.top > page.bottom) out.below.push(ref);
    else out.visible.push({ ref, y: box.top });
  }
  return out;
}

/** The note to open: among the calls on the screen, the nearest before the cursor when the cursor is on the screen, else the first one. */
export function noteOnScreen(): NoteRef | null {
  const { visible } = around();
  if (!visible.length) return null;
  const page = document.querySelector<HTMLElement>("main.editor")?.getBoundingClientRect();
  const view = activeEditor.view && !activeEditor.inNote ? activeEditor.view : null;
  if (view && page) {
    const caret = view.coordsAtPos(view.state.selection.head);
    if (caret.top >= page.top && caret.bottom <= page.bottom) {
      const before = visible.filter((v) => v.y <= caret.top + 1);
      if (before.length) return before[before.length - 1].ref;
    }
  }
  return visible[0].ref;
}

/** From the "no note open" state: the nearest note above the screen (-1) or below it (1); null when there is none. */
export function noteBeyondScreen(way: -1 | 1): NoteRef | null {
  const { above, below } = around();
  return way === -1 ? (above[above.length - 1] ?? null) : (below[0] ?? null);
}

/** Puts the pane of the notes back, and the cursor in the text right after the call of the note that was open. */
export function closeNotes() {
  const open = notesPane.open;
  notesPane.close();
  if (open) activeEditor.focusCall(open.sceneId, open.label);
}

export function toggleNotes() {
  if (notesPane.visible) {
    closeNotes();
    return;
  }
  const ref = noteOnScreen();
  if (ref) notesPane.show(ref);
  else notesPane.showEmpty();
}
