// Takes the page to the marker "where I am" (BACKLOG.md, B45): mounts its chapter, puts the cursor at the point and the line in the
// middle of the screen (or, for a marker on a title, the cursor at the start of the title). Used by the shortcut, the menu, the target of
// the navigation and of its header, and when the project is opened. Reaching it makes the arrow of the margin beat once (when the project opens too).
import { tick } from "svelte";
import { TextSelection } from "prosemirror-state";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { bookmark, type TitleSpot } from "$lib/stores/bookmark.svelte";
import { positionOf } from "$lib/editor/revisionPlugin";

let seq = 0;

/** The arrow of the margin beats once, to draw the eye (the class is taken off when the beat is over). */
export function flashBookmark() {
  const dot = document.querySelector<HTMLElement>(".editor .bm-dot");
  if (!dot) return;
  dot.classList.remove("bm-flash");
  void dot.offsetWidth; // (the beat starts again if it was going)
  dot.classList.add("bm-flash");
  dot.addEventListener("animationend", () => dot.classList.remove("bm-flash"), { once: true });
}

/** The navigation goes to the row of the marker too: the reading mark is set there, as a click in the navigation does. When the row is not in
 * view in the navigation, the list scrolls to put it in the middle of its height, as far as the list allows (it is asked before the reading
 * mark is moved: the navigation follows that mark by itself, to the nearest edge). */
async function showRow(rowId: string) {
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
}

/** A marker on a title: the page goes to the title, in the middle of the screen, and the cursor to its start. */
async function revealTitle(spot: TitleSpot, options: { focus?: boolean; flash?: boolean }): Promise<boolean> {
  const chapter = spot.kind === "scene" ? doc.chapterOf(spot.id) : doc.chapters.find((c) => c.id === spot.id);
  if (!chapter) return false;
  const mine = ++seq;
  doc.navigating = true;
  try {
    doc.mountAround(chapter.id);
    await tick();
    await new Promise((r) => requestAnimationFrame(r));
    if (mine !== seq) return false;
    // (a chapter whose title is not shown: the page goes to its first scene)
    const first = chapter.scenes[0];
    const heading = document.getElementById(spot.kind === "scene" ? `sc-${spot.id}` : `ch-${chapter.id}`) ?? (first ? document.getElementById(`sc-${first.id}`) : null);
    if (!heading) return false;
    const editor = document.querySelector(".editor") as HTMLElement | null;
    const page = editor?.getBoundingClientRect();
    const at = heading.getBoundingClientRect();
    if (editor && page) editor.scrollBy({ top: at.top + at.height / 2 - (page.top + page.height / 2), behavior: "instant" });
    const title = heading.querySelector<HTMLElement>(".title-text");
    if (options.focus !== false && title) {
      title.focus();
      getSelection()?.collapse(title, 0);
    }
    if (spot.kind === "scene") doc.setCurrentScene(spot.id);
    else doc.setCurrentChapter(chapter.id);
    await showRow(spot.kind === "scene" ? spot.id : chapter.id);
    await new Promise((r) => setTimeout(r, 100));
    if (options.flash !== false) flashBookmark();
    return true;
  } finally {
    if (mine === seq) doc.navigating = false;
  }
}

/** `focus`: the cursor is put in the text, ready to write (the page stays where it is when the marker is not found). `flash`: the arrow
 * beats once when the page has arrived (it does by default, when the project opens too). */
export async function revealBookmark(options: { focus?: boolean; flash?: boolean } = {}): Promise<boolean> {
  const place = bookmark.place;
  if (!place) return bookmark.onTitle ? revealTitle(bookmark.onTitle, options) : false;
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
    // (a raw text that is a file of its own has only the row of its chapter)
    await showRow(owner.raw || owner.sceneless ? owner.id : place.sceneId);
    await new Promise((r) => setTimeout(r, 100));
    if (options.flash !== false) flashBookmark();
    return true;
  } finally {
    if (mine === seq) doc.navigating = false;
  }
}
