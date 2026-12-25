// Takes the page to the passage of a comment: mounts its chapter, and puts the passage in the middle of the screen, selected. A comment
// in a footnote opens the note in its pane; a comment on a title takes the page to the start of the scene.
import { tick } from "svelte";
import { TextSelection } from "prosemirror-state";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { comments } from "$lib/stores/comments.svelte";
import { notesPane } from "$lib/stores/notesPane.svelte";
import { positionOf } from "$lib/editor/revisionPlugin";
import { revealNote } from "$lib/editor/revealNote";

let seq = 0;

/** The text cursor goes to the start of the passage that a comment was on (the comment is being deleted): in the text, with the focus, and the page does not
 * move. Nothing is done for a comment in a note or on a title, or one that is not found. */
export function placeCursorAtComment(id: string): boolean {
  const found = comments.located.get(id);
  if (!found?.ok) return false;
  const { place } = found;
  if (place.note || place.title || place.block < 0) return false;
  const view = activeEditor.viewOf(place.sceneId);
  const from = view ? positionOf(view.state, place.block, place.start, false) : null;
  if (!view || from === null) return false;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from)));
  view.focus();
  return true;
}

export async function revealComment(id: string | null) {
  if (!id) return;
  const found = comments.located.get(id);
  if (!found?.ok) return;
  const { place } = found;
  const owner = doc.chapterOf(place.sceneId);
  if (!owner) return;
  if (place.note) {
    notesPane.show({ sceneId: place.sceneId, label: place.note }, false);
    await revealNote({ sceneId: place.sceneId, label: place.note });
    return;
  }
  const mine = ++seq;
  doc.navigating = true; // nothing else may move the scroll position meanwhile
  try {
    doc.mountAround(owner.id);
    await tick();
    await new Promise((r) => requestAnimationFrame(r)); // the editors have laid out
    if (mine !== seq) return;
    const view = activeEditor.viewOf(place.sceneId);
    if (place.title) {
      // a title: the page goes to the title itself (of the project, of the chapter or of the scene), not to the text under it
      const id = place.title === "project" ? "project-title" : place.title === "chapter" ? `ch-${owner.id}` : `sc-${place.sceneId}`;
      const el = document.getElementById(id) ?? view?.dom;
      el?.scrollIntoView({ block: "center", behavior: "instant" });
    } else if (!view) {
      return;
    } else if (place.block < 0) {
      view.dom.scrollIntoView({ block: "start", behavior: "instant" });
    } else {
      const from = positionOf(view.state, place.block, place.start, false);
      const to = positionOf(view.state, place.endBlock ?? place.block, place.end, true);
      if (from !== null && to !== null) {
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, Math.max(from, to))).scrollIntoView());
        const middle = view.coordsAtPos(from);
        const page = document.querySelector(".editor")?.getBoundingClientRect();
        if (page) (document.querySelector(".editor") as HTMLElement).scrollBy({ top: middle.top - (page.top + page.height / 2), behavior: "instant" });
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  } finally {
    if (mine === seq) doc.navigating = false;
  }
}
