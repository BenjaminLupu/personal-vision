// Takes the page to the marker "where I am" (BACKLOG.md, B45): mounts its chapter, puts the cursor at the point and the line in the
// middle of the screen. Used by the shortcut, the menu, the target of the navigation and of its header, and when the project is opened.
import { tick } from "svelte";
import { TextSelection } from "prosemirror-state";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { bookmark } from "$lib/stores/bookmark.svelte";
import { positionOf } from "$lib/editor/revisionPlugin";

let seq = 0;

/** `focus`: the cursor is put in the text, ready to write (the page stays where it is when the marker is not found). */
export async function revealBookmark(options: { focus?: boolean } = {}): Promise<boolean> {
  const place = bookmark.place;
  if (!place) return false;
  const owner = doc.chapterOf(place.sceneId);
  if (!owner) return false;
  const mine = ++seq;
  doc.navigating = true; // nothing else may move the scroll position meanwhile
  try {
    doc.mountAround(owner.id);
    await tick();
    await new Promise((r) => requestAnimationFrame(r)); // the editors have laid out
    if (mine !== seq) return false;
    const view = activeEditor.viewOf(place.sceneId);
    if (!view) return false;
    const pos = positionOf(view.state, place.block, place.offset, true);
    if (pos === null) return false;
    let tr = view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)).scrollIntoView();
    view.dispatch(tr);
    if (options.focus !== false) view.focus();
    const middle = view.coordsAtPos(pos);
    const editor = document.querySelector(".editor") as HTMLElement | null;
    const page = editor?.getBoundingClientRect();
    if (editor && page) editor.scrollBy({ top: middle.top - (page.top + page.height / 2), behavior: "instant" });
    doc.setCurrentScene(place.sceneId);
    // the navigation goes to the row of the marker too: the reading mark is set there, as a click in the navigation does (a raw text that is a
    // file of its own has only the row of its chapter)
    const rowId = owner.raw || owner.sceneless ? owner.id : place.sceneId;
    // when the row of the marker is not in view in the navigation, the list scrolls to put it in the middle of its height, as far as the
    // list allows (it is asked before the reading mark is moved: the navigation follows that mark by itself, to the nearest edge)
    const row = document.querySelector(`[data-row-id="${CSS.escape(rowId)}"]`);
    const list = row?.closest(".tree") as HTMLElement | null;
    const hidden = (() => {
      if (!row || !list) return false;
      const r = row.getBoundingClientRect();
      const l = list.getBoundingClientRect();
      return r.top < l.top || r.bottom > l.bottom;
    })();
    doc.readingId = rowId;
    doc.readingPinned = true;
    await tick();
    if (hidden && row && list) {
      const r = row.getBoundingClientRect();
      const l = list.getBoundingClientRect();
      list.scrollTop += r.top + r.height / 2 - (l.top + l.height / 2);
    }
    await new Promise((r) => setTimeout(r, 100));
    return true;
  } finally {
    if (mine === seq) doc.navigating = false;
  }
}
