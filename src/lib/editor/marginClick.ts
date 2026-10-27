// A click in the margin of the page (BACKLOG.md, B3): left or right of the text, on the paper or beyond it. The cursor goes to
// the start of the line at the height of the click when it was on the left, to its end when it was on the right. The line is
// one of the text of a scene or the title of a chapter or of a scene.
import { Selection } from "prosemirror-state";
import { activeEditor } from "$lib/stores/activeEditor.svelte";

// (the name Selection is taken by ProseMirror's here) `modify` is not in the standard typings, but every engine of ours has it
type DomSelection = NonNullable<ReturnType<typeof getSelection>> & { modify?: (alter: string, direction: string, granularity: string) => void };

/** `scroller` is the page's scrolling area, `paper` the sheet itself. Returns true when the click has been taken. */
export function marginClick(e: MouseEvent, scroller: HTMLElement, paper: HTMLElement): boolean {
  if (e.button !== 0 || e.detail > 1 || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return false;
  // only the margins themselves: not the text, a title, a button, nor the scroll bar
  if (e.target !== scroller && e.target !== paper) return false;
  if (e.clientX >= scroller.getBoundingClientRect().left + scroller.clientWidth) return false;
  const box = paper.getBoundingClientRect();
  const atEnd = e.clientX > box.left + box.width / 2;
  const y = e.clientY;

  const view = activeEditor.viewAtHeight(y);
  if (view) {
    const r = view.dom.getBoundingClientRect();
    // somewhere inside the line (a little way in from its start: right on the start of a wrapped line, the position
    // is also the end of the line above) ...
    const hit = view.posAtCoords({ left: r.left + 40, top: Math.min(Math.max(y, r.top + 1), r.bottom - 1) });
    if (!hit) return false;
    view.focus();
    view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(hit.pos))).scrollIntoView());
    // ... then to the start or the end of that line, as the Home and End keys do (which also decides on which of the two
    // lines a position at a wrap is drawn)
    (getSelection() as DomSelection | null)?.modify?.("move", atEnd ? "forward" : "backward", "lineboundary");
    return true;
  }

  // not in a scene's text: perhaps in a title (the heading spans the whole width of the sheet)
  const heading = document
    .elementsFromPoint(box.left + box.width / 2, y)
    .find((el) => paper.contains(el) && el.matches("h1, h2, .project-title"));
  const title = heading?.querySelector<HTMLElement>(".title-text");
  if (!title) return false;
  title.focus();
  getSelection()?.collapse(title, atEnd ? title.childNodes.length : 0);
  return true;
}

/**
 * A double click in the left margin of the page, at the height of a line of the text of a scene (the marker "where I am", B45): the
 * editor of the scene and the position of the end of that line. Null when it is not there (right margin, text, title, scroll bar).
 */
export function marginPoint(e: MouseEvent, scroller: HTMLElement, paper: HTMLElement): { view: NonNullable<ReturnType<typeof activeEditor.viewAtHeight>>; pos: number } | null {
  if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return null;
  if (e.target !== scroller && e.target !== paper) return null;
  if (e.clientX >= scroller.getBoundingClientRect().left + scroller.clientWidth) return null;
  const box = paper.getBoundingClientRect();
  if (e.clientX >= box.left + box.width / 2) return null;
  const view = activeEditor.viewAtHeight(e.clientY);
  if (!view) return null;
  const r = view.dom.getBoundingClientRect();
  const hit = view.posAtCoords({ left: r.right - 2, top: Math.min(Math.max(e.clientY, r.top + 1), r.bottom - 1) });
  return hit ? { view, pos: hit.pos } : null;
}

/**
 * A double click in the left margin of the page, at the height of the title of a scene, of a chapter or of a part (the marker "where I am"):
 * which title it is. Null when it is not there (right margin, text, the title of the project, scroll bar).
 */
export function marginTitle(e: MouseEvent, scroller: HTMLElement, paper: HTMLElement): { kind: "scene" | "chapter"; id: string } | null {
  if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return null;
  if (e.target !== scroller && e.target !== paper) return null;
  if (e.clientX >= scroller.getBoundingClientRect().left + scroller.clientWidth) return null;
  const box = paper.getBoundingClientRect();
  if (e.clientX >= box.left + box.width / 2) return null;
  const heading = document.elementsFromPoint(box.left + box.width / 2, e.clientY).find((el) => paper.contains(el) && el.matches("h1[id^='ch-'], h2[id^='sc-']"));
  if (!heading) return null;
  return heading.id.startsWith("sc-") ? { kind: "scene", id: heading.id.slice(3) } : { kind: "chapter", id: heading.id.slice(3) };
}
