// The arrow keys at the edge of a scene lead into the next or the previous scene (BACKLOG.md, B1): the novel reads as one
// continuous text although every scene has an editor of its own. Asterisms and folded scenes are stepped over.
import { tick } from "svelte";
import { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { doc } from "$lib/stores/document.svelte";
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { neighbourScene } from "$lib/project/scenes";

export type Way = "up" | "down" | "left" | "right";

/** Called for an arrow key pressed in the editor of `sceneId`. Returns true when the key is taken because the cursor
 * is at the edge of the scene and another scene is to be entered; false leaves the key to the editor. */
export function crossScene(sceneId: string, view: EditorView, way: Way): boolean {
  const forward = way === "down" || way === "right";
  // Where the caret is comes from the page, not from the editor's state: with keys that come close together (a key held
  // down) the state has not always caught up with the caret yet.
  const caret = (view.root as Document).getSelection?.();
  if (!caret || !caret.isCollapsed || !caret.anchorNode || !view.dom.contains(caret.anchorNode)) return false;
  let pos: number;
  try {
    pos = view.posAtDOM(caret.anchorNode, caret.anchorOffset);
  } catch {
    return false;
  }
  const $pos = view.state.doc.resolve(pos);
  if ($pos.depth === 0) return false;
  if (forward ? $pos.after() < view.state.doc.content.size : $pos.before() > 0) return false; // not in the last / first block
  // the caret as it is drawn: at the end of a line that wraps, the editor's own coordinates may give the next line
  const drawn = caret.getRangeAt(0).getClientRects()[0];
  const here = drawn && drawn.height > 0 ? drawn : view.coordsAtPos(pos);
  const half = (here.bottom - here.top) / 2;
  const atEdge =
    way === "right" ? pos === $pos.end()
    : way === "left" ? pos === $pos.start()
    : way === "down" ? view.coordsAtPos($pos.end(), -1).bottom - here.bottom < half // on the last line of the block
    : here.top - view.coordsAtPos($pos.start()).top < half; // on its first line
  if (!atEdge) return false;
  const target = neighbourScene(doc.chapters, sceneId, forward ? 1 : -1);
  if (!target) return false;
  void enter(target, way, here.left);
  return true;
}

async function enter(target: { chapterIndex: number; sceneId: string }, way: Way, x: number) {
  const forward = way === "down" || way === "right";
  let mounted = false;
  // the chapter of the scene may not be on the page yet (chapters are mounted as the reader goes)
  while (!doc.chapters[target.chapterIndex]?.mounted) {
    if (!(forward ? doc.mountNext() : doc.mountPrevious())) return;
    mounted = true;
  }
  await tick();
  if (mounted) await new Promise((r) => requestAnimationFrame(r)); // the new editors are laid out
  const view = activeEditor.viewOf(target.sceneId);
  if (!view) return;
  const start = Selection.atStart(view.state.doc);
  const end = Selection.atEnd(view.state.doc);
  let selection = way === "right" ? start : way === "left" ? end : null;
  if (!selection) {
    // up and down keep the horizontal position, as inside a text: the first (or last) line, under (or over) the cursor
    const edge = way === "down" ? start : end;
    const line = view.coordsAtPos(edge.head);
    const hit = view.posAtCoords({ left: x, top: (line.top + line.bottom) / 2 });
    selection = hit ? Selection.near(view.state.doc.resolve(hit.pos)) : edge;
  }
  view.focus();
  view.dispatch(view.state.tr.setSelection(selection).scrollIntoView());
}
