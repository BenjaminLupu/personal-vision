// Draws the marker "where I am" in the editor of a scene (BACKLOG.md, B45): a plain dot in the left margin of the page, at the height of
// the line the marked character is on. A double click on it takes the marker off. Nothing here touches the text.
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { schema } from "./schema";
import { bookmark } from "$lib/stores/bookmark.svelte";
import { t } from "$lib/i18n";

const key = new PluginKey("bookmark");

function dot(): HTMLElement {
  const anchor = document.createElement("span");
  anchor.className = "bm-anchor";
  anchor.contentEditable = "false";
  const point = document.createElement("span");
  point.className = "bm-dot";
  point.title = t("Where I am: the project opens here. Double-click to take it off.");
  point.addEventListener("dblclick", (e) => {
    e.preventDefault();
    e.stopPropagation();
    bookmark.clear();
  });
  point.addEventListener("mousedown", (e) => e.preventDefault()); // (the focus stays in the text)
  anchor.append(point);
  return anchor;
}

export function bookmarkPlugin(): Plugin {
  return new Plugin({
    key,
    props: {
      decorations(state) {
        let at = -1;
        state.doc.descendants((node, pos) => {
          if (at >= 0) return false;
          if (node.isText && node.marks.some((m) => m.type === schema.marks.bookmark)) {
            at = pos; // (the start of the marked character: on its line, even when it is the space that ends the line)
            return false;
          }
          return true;
        });
        return at >= 0 ? DecorationSet.create(state.doc, [Decoration.widget(at, dot, { side: -1, key: "bookmark" })]) : null;
      }
    }
  });
}
