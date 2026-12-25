// Draws the marker "where I am" in the editor of a scene (BACKLOG.md, B45): an oval with a flag planted in it (the icon of the marker, "I stopped here") in the left margin of the page, at the height of
// the line the marked character is on. A double click on it takes the marker off, and so does Delete in the menu of a right click. Nothing here touches the text.
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { schema } from "./schema";
import { bookmark } from "$lib/stores/bookmark.svelte";
import { bookmarkMenu } from "$lib/bookmark/menu";
import { t } from "$lib/i18n";
import { MARKER_SHAPE } from "$lib/components/markerShape";

const key = new PluginKey("bookmark");

/** The oval with a flag (the icon "marker" of Icon.svelte, same shape), drawn here because the widget is not a component. */
function flag(): SVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const part of MARKER_SHAPE) {
    const shape = document.createElementNS(ns, part.tag);
    for (const [k, v] of Object.entries(part.attrs)) shape.setAttribute(k, v);
    svg.append(shape);
  }
  return svg;
}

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
  point.addEventListener("contextmenu", bookmarkMenu); // (a right click: Delete)
  point.append(flag());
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
