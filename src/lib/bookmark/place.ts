// Puts the marker "where I am" (BACKLOG.md, B45) at a place of the text of a scene: the end of the line that a double click in the right
// margin of the page was at the height of.
import { activeEditor } from "$lib/stores/activeEditor.svelte";
import { bookmark } from "$lib/stores/bookmark.svelte";
import { doc } from "$lib/stores/document.svelte";
import { toast } from "$lib/stores/toast.svelte";
import { baseOffsetAt } from "$lib/editor/revisionPlugin";
import type { EditorView } from "prosemirror-view";
import { blockText } from "$lib/search/engine";
import { t } from "$lib/i18n";

/** Says whether the marker was put. */
export function placeBookmark(view: EditorView, pos: number): boolean {
  const sceneId = activeEditor.sceneIdOf(view);
  if (!sceneId) return false;
  const spot = baseOffsetAt(view.state, pos);
  if (!spot) {
    toast.show(t("This text is a proposed change: accept or refuse it before putting the marker there."));
    return false;
  }
  // an empty paragraph has no character to carry the marker: it goes to the end of the last text before it
  const paragraphs = doc.findScene(sceneId)?.paragraphs ?? [];
  let { block, offset } = spot;
  while (offset === 0 && block > 0) {
    block--;
    offset = blockText(paragraphs[block] ?? "").length;
  }
  if (offset === 0) return false;
  return bookmark.put({ sceneId, block, offset });
}

/** Puts the marker on the title of a scene, of a chapter or of a part, from a double click in the margin at the height of that title. */
export function placeBookmarkOnTitle(spot: { kind: "scene" | "chapter"; id: string }): boolean {
  return bookmark.putTitle(spot);
}
