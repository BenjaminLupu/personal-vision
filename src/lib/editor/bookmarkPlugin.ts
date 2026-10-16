// Draws the marker "where I am" in the editor of a scene (BACKLOG.md, B45): a target (the icon of the target buttons of the tabs) in the left margin of the page, at the height of
// the line the marked character is on. A double click on it takes the marker off. Nothing here touches the text.
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { schema } from "./schema";
import { bookmark } from "$lib/stores/bookmark.svelte";
import { t } from "$lib/i18n";

const key = new PluginKey("bookmark");

/** The target of Lucide (the one of Icon.svelte), drawn here because the widget is not a component. */
function target(): SVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const r of [10, 6, 2]) {
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", "12");
    c.setAttribute("cy", "12");
    c.setAttribute("r", String(r));
    svg.append(c);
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
  point.append(target());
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
