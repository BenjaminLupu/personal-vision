// The tab "Notes" of the panel on the right (Ctrl+Alt+N): which note it shows when it is opened, where the notes are in relation to the
// screen of the text, and how a first note is made. The note that is open is `notesPane.open`; the tab is a view of it.
import { schema } from "$lib/editor/schema";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { doc } from "$lib/stores/document.svelte";
import { notesPane, type NoteRef } from "$lib/stores/notesPane.svelte";
import { panels } from "$lib/stores/panels.svelte";
import { rightTabs } from "$lib/stores/rightTabs.svelte";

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

/** The note nearest before the cursor: the last call before it in its scene, else the last note of the scenes before; null when there is none
 * (or no cursor in the text). */
export function noteBeforeCursor(): NoteRef | null {
  const view = activeEditor.view && !activeEditor.inNote ? activeEditor.view : null;
  const sceneId = view ? activeEditor.sceneIdOf(view) : null;
  if (!view || !sceneId) return null;
  const head = view.state.selection.head;
  let before: string | null = null;
  view.state.doc.descendants((node, pos) => {
    if (node.type === schema.nodes.footnote_ref && pos < head) before = String(node.attrs.label);
    return true;
  });
  if (before) return { sceneId, label: before };
  // none before the cursor in its scene: the last note of the scenes that come before
  const all = notesPane.all();
  const first = all.findIndex((r) => r.sceneId === sceneId);
  const earlier = first < 0 ? all.filter((r) => notesBefore(r.sceneId, sceneId)) : all.slice(0, first);
  return earlier[earlier.length - 1] ?? null;
}

/** Is scene `a` before scene `b` in the novel? */
function notesBefore(a: string, b: string): boolean {
  const order = doc.chapters.flatMap((c) => c.scenes.map((s) => s.id));
  return order.indexOf(a) >= 0 && order.indexOf(a) < order.indexOf(b);
}

/** The first note on the screen, when the cursor gives none. */
export function firstOnScreen(): NoteRef | null {
  return around().visible[0]?.ref ?? null;
}

/** The note that the tab shows when it opens with none selected: the one nearest before the cursor, else the first one on the screen; null
 * when there is none ("no note open"). */
export function noteForOpening(): NoteRef | null {
  return noteBeforeCursor() ?? firstOnScreen();
}

/** From the "no note open" state: the nearest note above the screen (-1) or below it (1); null when there is none. */
export function noteBeyondScreen(way: -1 | 1): NoteRef | null {
  const { above, below } = around();
  return way === -1 ? (above[above.length - 1] ?? null) : (below[0] ?? null);
}

/** Ctrl+Alt+N: the tab of the notes comes out on the note to show; when it is already out, the cursor goes back to the text. */
export function toggleNotesTab() {
  const out = panels.rightOpen && rightTabs.visible.notes && rightTabs.active === "notes";
  if (out) {
    const open = notesPane.open;
    if (open) activeEditor.focusCall(open.sceneId, open.label);
    return;
  }
  const ref = notesPane.open ?? noteForOpening();
  if (ref) notesPane.show(ref);
  else rightTabs.openTab("notes");
}

/** A note for the scene of the cursor: its call is put at the cursor (at the start of the scene when the cursor is elsewhere). */
export function createNote() {
  // (the pane of the notes takes the focus as it opens: the cursor is the one the text kept, not the start of the scene)
  const view = activeEditor.textView;
  let sceneId = view ? activeEditor.sceneIdOf(view) : null;
  if (!sceneId) {
    sceneId = doc.currentSceneId || doc.chapters.flatMap((c) => c.scenes)[0]?.id || null;
    if (!sceneId || !activeEditor.focusStart(sceneId)) return;
  }
  activeEditor.insertNote();
}
